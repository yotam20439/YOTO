import { q, one } from "./db";
import { isHebrewContent } from "./region";

/**
 * "New in the library": a push to people who turned notifications on (and didn't switch this off in their account),
 * when cards they haven't seen were added. At most once a day per person, in the evening (17:00–21:00 Israel time),
 * only about cards added since their last such push or their last visit to the library, never their own cards,
 * and, for someone abroad who uses the site in English, never about cards in Hebrew.
 * (The function keeps its old name: it used to be a weekly digest.)
 */
function israelHour() {
  return Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Jerusalem", hour: "numeric", hourCycle: "h23" }).format(new Date()));
}
export const digestTime = () => { const h = israelHour(); return h >= 17 && h < 21; };

export async function weeklyDigest(force = false) {
  if ((await import("./env")).IS_STAGING) return 0;
  if (!force && !digestTime()) return null;
  const now = Date.now();
  // one round a day, whichever visit to the site comes first in the window
  const gate = await one(`insert into kv(k,v) values('newcards_round',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 20 * 3600_000]);
  if (!gate && !force) return null;
  const fresh = await q(`select id, title, owner, tracks, preview, created_at from library
    where not hidden and created_at > now() - interval '7 days' order by original desc, pick desc, created_at desc limit 60`);
  if (!fresh.length) return 0;
  const { notify } = await import("./push");
  const people = await q(`select u.id, u.newcards_at, u.country, u.lang,
      (select max(ts) from events e where e.user_id=u.id and e.type='pageview' and e.path like '/library%') as seen_lib
    from users u where coalesce(u.weekly,true) and not u.blocked and exists (select 1 from push_subs p where p.user_id=u.id)`);
  let sent = 0;
  for (const u of people) {
    const since = Math.max(+new Date(u.newcards_at || 0), +new Date(u.seen_lib || 0), now - 7 * 24 * 3600_000);
    const abroadEn = u.country && u.country !== "IL" && u.lang === "en";
    const mine = fresh.filter((c: any) => c.owner !== u.id && +new Date(c.created_at) > since && !(abroadEn && isHebrewContent(c)));
    if (!mine.length) continue;
    const en = u.lang === "en";
    const [a, b] = mine.map((c: any) => c.title as string);
    const body = en
      ? (mine.length === 1 ? `"${a}" was just added. Add it to your player in one tap.` : mine.length === 2 ? `"${a}" and "${b}" were just added.` : `${mine.length} new cards, including "${a}" and "${b}".`)
      : (mine.length === 1 ? `"${a}" נוסף עכשיו. מוסיפים אותו לנגן בלחיצה.` : mine.length === 2 ? `"${a}" ו"${b}" נוספו עכשיו.` : `${mine.length} כרטיסים חדשים, בהם "${a}" ו"${b}".`);
    const n = await notify(u.id, { title: en ? "📚 New in the library" : "📚 חדש בספרייה", body: body.slice(0, 180), url: "/library", tag: "newcards" });
    if (n) { sent += n; await q("update users set newcards_at=now() where id=$1", [u.id]); }
  }
  return sent;
}
