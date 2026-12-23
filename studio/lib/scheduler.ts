/**
 * Our own clock for the jobs Vercel's cron runs (vercel.json), for when the site runs as one long-lived server
 * (Railway). It only starts on the live Railway site (HAS_SCHEDULER without Vercel), and calls the same routes
 * Vercel would, on this server, with the internal secret (derived from SESSION_SECRET). Times are UTC, like vercel.json.
 */
import { RAILWAY_LIVE } from "./env";
import { internalSecret } from "./auth";

type Job = { path: string; every?: number; at?: [number, number][] };
const JOBS: Job[] = [
  { path: "/api/cron/tick", every: 5 },
  { path: "/api/cron/follow", at: [[4, 30]] },
  { path: "/api/cron/newcards", at: [[16, 15]] },
  { path: "/api/cron/summary", at: [[7, 2], [12, 2], [18, 2]] },
];

let started = false;
export function startScheduler() {
  if (started || !RAILWAY_LIVE) return;
  started = true;
  const port = process.env.PORT || "3000";
  const run = (path: string) => fetch(`http://127.0.0.1:${port}${path}`, {
    headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(300_000),
  }).then((r) => { if (!r.ok) console.error("scheduler", path, r.status); }).catch((e) => console.error("scheduler", path, e?.message || e));
  let last = -1;
  setInterval(() => {
    const d = new Date();
    const minute = Math.floor(d.getTime() / 60_000);
    if (minute === last) return; // once per minute, even if the timer fires twice in it
    last = minute;
    const h = d.getUTCHours(), m = d.getUTCMinutes();
    for (const j of JOBS) {
      if (j.every && m % j.every === 0) run(j.path);
      if (j.at?.some(([ah, am]) => ah === h && am === m)) run(j.path);
    }
    // the radio panel (Railway service radio-admin) sleeps when nobody uses it; it plans the broadcast a week ahead
    // and refreshes that plan when it wakes, so we wake it every 6 hours (any request does)
    if (m === 7 && h % 6 === 1) wakeRadioPanel();
  }, 15_000).unref?.();
  console.log("scheduler: started");
}

function wakeRadioPanel() {
  const panel = (process.env.RADIO_ADMIN_URL || "https://radio-admin-production.up.railway.app").replace(/\/$/, "");
  fetch(`${panel}/credits`, { signal: AbortSignal.timeout(120_000) })
    .then((r) => { if (!r.ok) console.error("radio wake", r.status); })
    .catch((e) => console.error("radio wake", e?.message || e));
}
