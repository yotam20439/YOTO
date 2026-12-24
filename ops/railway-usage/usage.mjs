/**
 * Railway usage for the admin page, as a scheduled job (Railway cron service "railway-usage", hourly).
 *
 * It is the only place that holds a Railway API token (RAILWAY_API_TOKEN on this service; a project token is enough
 * and is tried first). It has no web address: it reads the usage from Railway's API, writes the result to the
 * database (settings 'railway_usage'), and exits. The website (studio/lib/railway.ts) only reads that row, so the
 * public site never holds a key to the Railway account.
 *
 * Needs: DATABASE_URL, RAILWAY_API_TOKEN. RAILWAY_PROJECT_ID is set by Railway itself.
 */
import pg from "pg";

const API = "https://backboard.railway.com/graphql/v2";
const MIN_MONTH = 43200;
const PRICE = {
  CPU_USAGE: 20 / MIN_MONTH,
  // $20 per vCPU per month
  MEMORY_USAGE_GB: 10 / MIN_MONTH,
  // $10 per GB of memory per month
  NETWORK_TX_GB: 0.05,
  // $0.05 per GB sent out
  DISK_USAGE_GB: 0.15 / MIN_MONTH,
  // $0.15 per GB of volume per month
  BACKUP_USAGE_GB: 0.15 / MIN_MONTH
};
const MEASUREMENTS = Object.keys(PRICE);

let cache = null;
let mode = null;
async function call(query, variables, how) {
  const t = process.env.RAILWAY_API_TOKEN || "";
  const res = await fetch(API, {
    method: "POST",
    headers: { ...how === "bearer" ? { Authorization: `Bearer ${t}` } : { "Project-Access-Token": t }, "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(15e3),
    cache: "no-store"
  });
  const j = await res.json().catch(() => null);
  return { ok: res.ok && !!j, data: j?.data || null, error: j?.errors?.[0]?.message || (res.ok ? "" : `Railway answered ${res.status}`) };
}
async function gql(query, variables) {
  const r = await call(query, variables, mode || "project");
  if (!r.data && !mode) {
    const b = await call(query, variables, "bearer");
    if (b.data) {
      mode = "bearer";
      return b;
    }
  }
  if (r.data && !mode) mode = "project";
  return r;
}
const cost = (m, v) => (PRICE[m] || 0) * (Number(v) || 0);
async function fromMetrics(projectId, start, now) {
  const step = 3600;
  const r = await gql(
    `query($p: String!, $m: [MetricMeasurement!]!, $s: DateTime!, $e: DateTime!) {
       metrics(projectId: $p, measurements: $m, startDate: $s, endDate: $e, sampleRateSeconds: ${step}, groupBy: [SERVICE_ID]) { measurement tags { serviceId } values { ts value } }
     }`,
    { p: projectId, m: ["CPU_USAGE", "MEMORY_USAGE_GB", "NETWORK_TX_GB", "DISK_USAGE_GB"], s: start.toISOString(), e: now.toISOString() }
  );
  if (!r.data?.metrics) return null;
  const usage = [];
  const days = {};
  for (const m of r.data.metrics) {
    let total = 0;
    for (const v of m.values || []) {
      const amount = m.measurement === "NETWORK_TX_GB" ? v.value : v.value * (step / 60);
      total += amount;
      const day = new Date(v.ts * 1e3).toISOString().slice(0, 10);
      days[day] = (days[day] || 0) + cost(m.measurement, amount);
    }
    usage.push({ measurement: m.measurement, value: total, tags: { serviceId: m.tags?.serviceId || "" } });
  }
  return { usage, days };
}
async function railwayUsage() {
  if (!process.env.RAILWAY_API_TOKEN) return { ok: false, reason: "no_token" };
  const projectId = process.env.RAILWAY_PROJECT_ID;
  if (!projectId) return { ok: false, reason: "error", error: "RAILWAY_PROJECT_ID \u05D7\u05E1\u05E8" };
  if (cache && Date.now() - cache.at < (cache.v.ok ? 10 : 2) * 6e4) return cache.v;
  let v;
  try {
    const svc = await gql(`query($p: String!) { project(id: $p) { services { edges { node { id name } } } } }`, { p: projectId });
    if (!svc.data?.project) throw new Error(`${svc.error || "no project"} (\u05E9\u05DC\u05D1: \u05E7\u05E8\u05D9\u05D0\u05EA \u05D4\u05E4\u05E8\u05D5\u05D9\u05E7\u05D8)`);
    const bill = await gql(`query($p: String!) { project(id: $p) { workspace { customer { currentUsage billingPeriod { start end } } } } }`, { p: projectId });
    const head = { project: { ...svc.data.project, workspace: bill.data?.project?.workspace || null } };
    const now = /* @__PURE__ */ new Date();
    const bp = head?.project?.workspace?.customer?.billingPeriod;
    const start = bp?.start ? new Date(bp.start) : new Date(now.getTime() - 30 * 864e5);
    const end = bp?.end ? new Date(bp.end) : new Date(start.getTime() + 30 * 864e5);
    const dailyFromMetrics = {};
    const dayStarts = [];
    for (let d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())); d < now; d = new Date(d.getTime() + 864e5)) dayStarts.push(d);
    const daily = dayStarts.slice(-31).map((d, i) => {
      const s = d < start ? start : d;
      const e = new Date(Math.min(d.getTime() + 864e5, now.getTime()));
      return `d${i}: usage(projectId: $p, measurements: $m, startDate: "${s.toISOString()}", endDate: "${e.toISOString()}", includeDeleted: true) { measurement value }`;
    });
    const main = await gql(
      `query($p: String!, $m: [MetricMeasurement!]!, $s: DateTime!, $e: DateTime!) {
         usage(projectId: $p, measurements: $m, groupBy: [SERVICE_ID], startDate: $s, endDate: $e, includeDeleted: true) { measurement value tags { serviceId } }
       }`,
      { p: projectId, m: MEASUREMENTS, s: start.toISOString(), e: now.toISOString() }
    );
    if (!main.data?.usage) {
      const fb = await fromMetrics(projectId, start, now);
      if (!fb) throw new Error(`${main.error || "no usage"} (\u05E9\u05DC\u05D1: \u05E7\u05E8\u05D9\u05D0\u05EA \u05D4\u05E9\u05D9\u05DE\u05D5\u05E9)`);
      main.data = { usage: fb.usage };
      Object.assign(dailyFromMetrics, fb.days);
    }
    const extra = await gql(
      `query($p: String!, $m: [MetricMeasurement!]!) {
         estimatedUsage(projectId: $p, measurements: $m, includeDeleted: true) { measurement estimatedValue }
         ${daily.join("\n")}
       }`,
      { p: projectId, m: MEASUREMENTS }
    );
    const data = { ...extra.data || {}, usage: main.data.usage };
    const names = new Map((head?.project?.services?.edges || []).map((x) => [x.node.id, x.node.name]));
    const bySvc = /* @__PURE__ */ new Map();
    const byRes = /* @__PURE__ */ new Map();
    for (const u of data.usage || []) {
      const c = cost(u.measurement, u.value);
      const id = u.tags?.serviceId || "";
      bySvc.set(id, (bySvc.get(id) || 0) + c);
      byRes.set(u.measurement, (byRes.get(u.measurement) || 0) + c);
    }
    const spent = [...bySvc.values()].reduce((a, b) => a + b, 0);
    const est = (data.estimatedUsage || []).reduce((a, u) => a + cost(u.measurement, u.estimatedValue), 0);
    const elapsed = Math.max(0.01, (now.getTime() - start.getTime()) / (end.getTime() - start.getTime()));
    const forecast = est > 0 ? Math.max(est, spent) : spent / elapsed;
    const days = dayStarts.slice(-31).map((d, i) => {
      const day = d.toISOString().slice(0, 10);
      return { day, dollars: data[`d${i}`] ? data[`d${i}`].reduce((a, u) => a + cost(u.measurement, u.value), 0) : dailyFromMetrics[day] || 0 };
    });
    const cur = head?.project?.workspace?.customer?.currentUsage;
    v = {
      ok: true,
      at: Date.now(),
      period: { start: start.toISOString(), end: end.toISOString() },
      spent,
      forecast,
      current: typeof cur === "number" ? cur : null,
      services: [...bySvc.entries()].map(([id, dollars]) => ({ id, name: names.get(id) || (id ? "\u05E9\u05D9\u05E8\u05D5\u05EA \u05E9\u05E0\u05DE\u05D7\u05E7" : "\u05DB\u05DC\u05DC\u05D9"), dollars })).sort((a, b) => b.dollars - a.dollars),
      resources: [...byRes.entries()].map(([key, dollars]) => ({ key, dollars })).sort((a, b) => b.dollars - a.dollars),
      days
    };
  } catch (e) {
    v = { ok: false, reason: "error", error: String(e?.message || e).slice(0, 200) };
  }
  cache = { at: Date.now(), v };
  return v;
}

async function save(v) {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set");
  const internal = /\.railway\.internal(?::\d+)?\//.test(url) || /sslmode=disable/.test(url);
  const db = new pg.Client({ connectionString: url, ssl: internal ? undefined : { rejectUnauthorized: false } });
  await db.connect();
  try {
    await db.query("insert into settings(k, v, updated_at) values('railway_usage', $1, $2) on conflict (k) do update set v=$1, updated_at=$2", [JSON.stringify(v), Date.now()]);
  } finally { await db.end(); }
}

const v = await railwayUsage();
await save({ ...v, at: v.at || Date.now() });
console.log("railway-usage:", v.ok ? `spent $${v.spent.toFixed(2)}, forecast $${v.forecast.toFixed(2)}` : `${v.reason} ${v.error || ""}`);
process.exit(0);
