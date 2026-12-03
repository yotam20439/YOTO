import { q, one } from "./db";

/**
 * Once a week, a short "new in the library" notification to people who turned notifications on
 * (and didn't switch the weekly one off in their account). Thursday evening; if nobody visited then,
 * the next visit on Friday or Saturday (daytime) sends it. Nothing is sent in a week with no new cards.
 */
function israelNow() {
  const p = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", weekday: "short", hour: "numeric", hourCycle: "h23" }).formatToParts(new Date());
  return { day: p.find((x) => x.type === "weekday")?.value || "", hour: Number(p.find((x) => x.type === "hour")?.value || 0) };
}
export const digestTime = () => { const t = israelNow(); return (t.day === "Thu" && t.hour >= 17 && t.hour < 21) || ((t.day === "Fri" || t.day === "Sat") && t.hour >= 9 && t.hour < 21); };

export async function weeklyDigest(force = false) {
  if (!force && !digestTime()) return null;
  const now = Date.now();
  const gate = await one(`insert into kv(k,v) values('weekly_digest',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 3 * 24 * 3600_000]);
  if (!gate) return null;
  const fresh = await q("select id, title from library where not hidden and created_at > now() - interval '7 days' order by original desc, pick desc, likes desc, created_at desc limit 20");
  if (!fresh.length) return 0;
  const [a, b] = fresh.map((r) => r.title as string);
  const body = fresh.length === 1 ? `"${a}" נוסף לספרייה השבוע. מוסיפים אותו לנגן בלחיצה.`
    : fresh.length === 2 ? `"${a}" ו"${b}" נוספו לספרייה השבוע.` : `${fresh.length} כרטיסים חדשים השבוע, בהם "${a}" ו"${b}".`;
  const { notify } = await import("./push");
  let sent = 0;
  for (const u of await q("select distinct u.id from users u join push_subs p on p.user_id=u.id where coalesce(u.weekly,true) and not u.blocked")) {
    sent += await notify(u.id, { title: "📚 חדש בספרייה", body: body.slice(0, 180), url: "/library", tag: "weekly" });
  }
  return sent;
}
