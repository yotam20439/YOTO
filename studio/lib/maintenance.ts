/**
 * Maintenance mode: the site is closed to everyone but the owner, who keeps working as usual
 * (and whose visits keep the background work running). Switched on and off from the admin page.
 */
import { one, q } from "./db";

let cache: { at: number; on: boolean } | null = null;

export async function maintenanceOn(): Promise<boolean> {
  if (cache && Date.now() - cache.at < 5_000) return cache.on;
  let on = false;
  try { on = (await one("select v from settings where k='maintenance'"))?.v === "on"; } catch {}
  cache = { at: Date.now(), on };
  return on;
}

export async function setMaintenance(on: boolean) {
  if (on) await q("insert into settings(k,v,updated_at) values('maintenance','on',$1) on conflict (k) do update set v='on', updated_at=$1", [Date.now()]);
  else await q("delete from settings where k='maintenance'");
  cache = { at: Date.now(), on };
}

// the site's pixel radio, wearing a yellow hard hat (16x16, same palette as the site's icons)
const HAT_RADIO = [
  "................", "................", "......yyyy......", ".....wyyYyy.....", "....wyyyYyyy....", "..YYYYYYYYYYYY..",
  "..rrrrrrrrrrrr..", "..rkkkkrwwwwrr..", "..rkSkkrrrrrrr..", "..rkkkkrwwwwrr..", "..rkSkkrrrrrrr..", "..rkkkkrrryrrr..",
  "..rrrrrrrrrrrr..", "...k........k...", "................", "................",
];
const COL: Record<string, string> = { k: "#181425", w: "#ffffff", y: "#fadc3c", Y: "#c8a01e", r: "#e63c3c", S: "#646978" };
const hatSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="128" height="128" shape-rendering="crispEdges" role="img" aria-label="">${
  HAT_RADIO.flatMap((row, y) => [...row].map((c, x) => (COL[c] ? `<rect x="${x}" y="${y}" width="1" height="1" fill="${COL[c]}"/>` : ""))).join("")}</svg>`;

export const MAINTENANCE_HTML = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Yoto Studio – בתחזוקה</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif;background:#fff7ec;color:#2b2b2b}
main{max-width:420px;padding:32px 24px;text-align:center}h1{font-size:1.6rem;margin:0 0 12px}p{line-height:1.6;margin:0 0 10px}.s{color:#777;font-size:.9rem}a{color:#999;font-size:.8rem}</style></head>
<body><main><div>${hatSvg()}</div><h1>האתר בתחזוקה</h1>
<p>אנחנו עושים כמה שינויים, ונחזור בקרוב.</p>
<p class="s">הכרטיסים שכבר בנגן ממשיכים לעבוד כרגיל.</p>
<p class="s" dir="ltr" lang="en">Yoto Studio is down for maintenance. Cards already on your player keep working.</p>
<p style="margin-top:28px"><a href="/?login=1">כניסת מנהל</a></p></main></body></html>`;
