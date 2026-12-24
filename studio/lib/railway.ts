/**
 * The site's own Railway usage, for the admin page: what each service (the site, the database) costs this billing
 * period, the forecast for the whole period against the $5 the Hobby plan includes, and a per-day split.
 *
 * The site itself holds no Railway token. A separate scheduled job (ops/railway-usage, Railway cron service
 * "railway-usage", hourly) reads Railway's API with its own token and writes the result here, to settings
 * 'railway_usage'. This only reads that row.
 */
import { one } from "./db";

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
export type RailwayResult = RailwayUsage | { ok: false; reason: "no_token" | "error" | "waiting"; error?: string };

/** The job runs every hour; numbers older than this are shown as stale rather than as today's. */
const STALE_MS = 3 * 3600_000;

export async function railwayUsage(): Promise<RailwayResult> {
  const row = await one("select v from settings where k='railway_usage'").catch(() => null);
  if (!row?.v) return { ok: false, reason: "waiting" };
  let v: any;
  try { v = JSON.parse(row.v); } catch { return { ok: false, reason: "error", error: "נתונים לא תקינים" }; }
  if (!v?.ok) return { ok: false, reason: v?.reason === "no_token" ? "no_token" : "error", error: v?.error };
  if (Date.now() - Number(v.at || 0) > STALE_MS) {
    const when = new Date(Number(v.at || 0)).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", dateStyle: "short", timeStyle: "short" });
    return { ok: false, reason: "error", error: `הנתונים לא התעדכנו מאז ${when}. כדאי לבדוק את השירות railway-usage ב-Railway.` };
  }
  return v as RailwayUsage;
}
