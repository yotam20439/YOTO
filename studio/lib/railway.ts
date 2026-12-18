/**
 * The site's own Railway usage, for the admin page: what each service (the site, the database) costs this billing
 * period, the forecast for the whole period against the $5 the Hobby plan includes, and a per-day split.
 *
 * Read from Railway's public API with a workspace token in RAILWAY_API_TOKEN (set only in Railway's variables).
 * The project id comes from Railway itself (RAILWAY_PROJECT_ID). Railway's usage values are summed per minute
 * (vCPU-minutes, GB-minutes) and egress in GB; the prices below are Railway's list prices, as the Railway CLI uses them.
 * The answer is kept for 10 minutes, since the server is one long-lived process.
 */

const API = "https://backboard.railway.com/graphql/v2";
const MIN_MONTH = 43_200;
const PRICE: Record<string, number> = {
  CPU_USAGE: 20 / MIN_MONTH, // $20 per vCPU per month
  MEMORY_USAGE_GB: 10 / MIN_MONTH, // $10 per GB of memory per month
  NETWORK_TX_GB: 0.05, // $0.05 per GB sent out
  DISK_USAGE_GB: 0.15 / MIN_MONTH, // $0.15 per GB of volume per month
  BACKUP_USAGE_GB: 0.15 / MIN_MONTH,
};
const MEASUREMENTS = Object.keys(PRICE);
export const INCLUDED = 5; // the Hobby plan includes $5 of usage a month

export type RailwayUsage = {
  ok: true;
  at: number;
  period: { start: string; end: string };
  /** this period so far, in dollars (list price) */
  spent: number;
  /** forecast for the whole period, in dollars */
  forecast: number;
  /** Railway's own figure for the bill so far, before the included $5 */
  current: number | null;
  services: { id: string; name: string; dollars: number }[];
  resources: { key: string; dollars: number }[];
  days: { day: string; dollars: number }[];
};
export type RailwayResult = RailwayUsage | { ok: false; reason: "no_token" | "error"; error?: string };

let cache: { at: number; v: RailwayResult } | null = null;

async function gql(query: string, variables: Record<string, unknown>) {
  const res = await fetch(API, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RAILWAY_API_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const j: any = await res.json().catch(() => null);
  if (!res.ok || !j || j.errors?.length) throw new Error(j?.errors?.[0]?.message || `Railway answered ${res.status}`);
  return j.data;
}

const cost = (m: string, v: number) => (PRICE[m] || 0) * (Number(v) || 0);

export async function railwayUsage(): Promise<RailwayResult> {
  if (!process.env.RAILWAY_API_TOKEN) return { ok: false, reason: "no_token" };
  const projectId = process.env.RAILWAY_PROJECT_ID;
  if (!projectId) return { ok: false, reason: "error", error: "RAILWAY_PROJECT_ID חסר" };
  if (cache && Date.now() - cache.at < (cache.v.ok ? 10 : 2) * 60_000) return cache.v;
  let v: RailwayResult;
  try {
    const head = await gql(
      `query($p: String!) { project(id: $p) { services { edges { node { id name } } }
         workspace { customer { currentUsage billingPeriod { start end } } } } }`,
      { p: projectId },
    );
    const now = new Date();
    const bp = head?.project?.workspace?.customer?.billingPeriod;
    const start = bp?.start ? new Date(bp.start) : new Date(now.getTime() - 30 * 86_400_000);
    const end = bp?.end ? new Date(bp.end) : new Date(start.getTime() + 30 * 86_400_000);
    // one usage read per day of the period so far (UTC days), all in one request
    const dayStarts: Date[] = [];
    for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())); d < now; d = new Date(d.getTime() + 86_400_000)) dayStarts.push(d);
    const daily = dayStarts.slice(-31).map((d, i) => {
      const s = d < start ? start : d;
      const e = new Date(Math.min(d.getTime() + 86_400_000, now.getTime()));
      return `d${i}: usage(projectId: $p, measurements: $m, startDate: "${s.toISOString()}", endDate: "${e.toISOString()}", includeDeleted: true) { measurement value }`;
    });
    const data = await gql(
      `query($p: String!, $m: [MetricMeasurement!]!, $s: DateTime!, $e: DateTime!) {
         usage(projectId: $p, measurements: $m, groupBy: [SERVICE_ID], startDate: $s, endDate: $e, includeDeleted: true) { measurement value tags { serviceId } }
         estimatedUsage(projectId: $p, measurements: $m, includeDeleted: true) { measurement estimatedValue }
         ${daily.join("\n")}
       }`,
      { p: projectId, m: MEASUREMENTS, s: start.toISOString(), e: now.toISOString() },
    );
    const names = new Map<string, string>((head?.project?.services?.edges || []).map((x: any) => [x.node.id, x.node.name]));
    const bySvc = new Map<string, number>();
    const byRes = new Map<string, number>();
    for (const u of data.usage || []) {
      const c = cost(u.measurement, u.value);
      const id = u.tags?.serviceId || "";
      bySvc.set(id, (bySvc.get(id) || 0) + c);
      byRes.set(u.measurement, (byRes.get(u.measurement) || 0) + c);
    }
    const spent = [...bySvc.values()].reduce((a, b) => a + b, 0);
    const est = (data.estimatedUsage || []).reduce((a: number, u: any) => a + cost(u.measurement, u.estimatedValue), 0);
    // if Railway gives no forecast, keep the pace so far
    const elapsed = Math.max(0.01, (now.getTime() - start.getTime()) / (end.getTime() - start.getTime()));
    const forecast = est > 0 ? Math.max(est, spent) : spent / elapsed;
    const days = dayStarts.slice(-31).map((d, i) => ({
      day: d.toISOString().slice(0, 10),
      dollars: (data[`d${i}`] || []).reduce((a: number, u: any) => a + cost(u.measurement, u.value), 0),
    }));
    const cur = head?.project?.workspace?.customer?.currentUsage;
    v = {
      ok: true, at: Date.now(),
      period: { start: start.toISOString(), end: end.toISOString() },
      spent, forecast, current: typeof cur === "number" ? cur : null,
      services: [...bySvc.entries()].map(([id, dollars]) => ({ id, name: names.get(id) || (id ? "שירות שנמחק" : "כללי"), dollars })).sort((a, b) => b.dollars - a.dollars),
      resources: [...byRes.entries()].map(([key, dollars]) => ({ key, dollars })).sort((a, b) => b.dollars - a.dollars),
      days,
    };
  } catch (e: any) {
    v = { ok: false, reason: "error", error: String(e?.message || e).slice(0, 200) };
  }
  cache = { at: Date.now(), v };
  return v;
}
