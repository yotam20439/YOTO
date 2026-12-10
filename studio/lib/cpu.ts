import { q } from "./db";

/**
 * The site's own CPU meter, for the admin page: how much processor time the site's server functions use (what Vercel
 * bills as "Fluid Active CPU"), per day, with the main kinds of work measured on their own. Each server instance keeps a
 * running total and writes it once a minute (instrumentation.ts) and at the end of each background round. It's an
 * estimate: Vercel's own number (on its usage page) is the one that counts, but this one shows where the time goes.
 */
let last: NodeJS.CpuUsage | null = null;
const parts = new Map<string, number>();

/** Run a piece of work and count its CPU time under a name (cover, jobs, background, daily). */
export async function measure<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const s = process.cpuUsage();
  try { return await fn(); }
  finally {
    const d = process.cpuUsage(s);
    parts.set(name, (parts.get(name) || 0) + (d.user + d.system) / 1000);
  }
}

/** Write what this instance used since the last write. */
export async function flushCpu() {
  if (process.env.NEXT_RUNTIME && process.env.NEXT_RUNTIME !== "nodejs") return;
  const now = process.cpuUsage();
  if (!last) { last = now; return; }
  const all = (now.user - last.user + now.system - last.system) / 1000;
  last = now;
  const rows: [string, number][] = [["all", all], ...parts.entries()];
  parts.clear();
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
  for (const [part, ms] of rows) {
    if (ms < 1) continue;
    await q(`insert into cpu_usage(day, part, ms) values($1,$2,$3)
             on conflict (day, part) do update set ms = cpu_usage.ms + excluded.ms`, [day, part, Math.round(ms)]).catch(() => {});
  }
}

export const PART_LABEL: Record<string, string> = {
  all: "הכול", cover: "ציור כריכות", jobs: "בניית כרטיסים והעלאה ל-Yoto", background: "עדכוני רקע (כל 10 דקות)", daily: "המשימה היומית",
};

/** For the admin page: per day for the last days, and per kind of work over 30 days. */
export async function cpuSummary(days = 30) {
  const rows = await q(`select day::text as day, part, ms::float as ms from cpu_usage where day > (now() at time zone 'Asia/Jerusalem')::date - $1::int order by day`, [days]).catch(() => []);
  const byDay = new Map<string, number>();
  const byPart = new Map<string, number>();
  for (const r of rows) {
    if (r.part === "all") byDay.set(r.day, (byDay.get(r.day) || 0) + r.ms);
    else byPart.set(r.part, (byPart.get(r.part) || 0) + r.ms);
  }
  const total = [...byDay.values()].reduce((a, b) => a + b, 0);
  const first = rows[0]?.day || null;
  return { total, byDay: [...byDay.entries()], byPart: [...byPart.entries()].sort((a, b) => b[1] - a[1]), first };
}
