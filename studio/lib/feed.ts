import { q, one } from "./db";
import { hideHebrew, isHebrewContent } from "./region";

/**
 * "What's new" for one user, as a stack of cards on the home page: posts from the admin, new episodes on their cards,
 * new library cards, what happened to cards they shared, requests that were filled. Nothing new: picks from the library.
 * A card the user swiped away never comes back (feed_dismiss).
 */
export type FeedItem = {
  key: string; dismiss: string[]; kind: "post" | "episode" | "library" | "libraries" | "activity" | "request" | "rec" | "welcome" | "family" | "level";
  tag: string; title: string; body: string; href?: string; cta?: string;
  img?: string; imgs?: string[]; icon?: string; at?: string;
};

const DAYS = 14;
const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];
const n = (x: any) => Number(x || 0);

export async function feedFor(userId: string): Promise<FeedItem[]> {
  const gone = new Set((await q("select key from feed_dismiss where user_id=$1", [userId])).map((r) => r.key as string));
  const abroad = await hideHebrew().catch(() => false);
  const out: FeedItem[] = [];
  const add = (it: FeedItem) => { if (!it.dismiss.every((k) => gone.has(k))) out.push(it); };

  // 1. posts from the admin
  const { audienceIds } = await import("./audience");
  for (const p of await q(`select id, title, body, icon, url, created_at, audience from posts where in_feed and created_at > now() - interval '30 days' order by created_at desc limit 10`)) {
    const aud = typeof p.audience === "string" ? JSON.parse(p.audience) : p.audience;
    if (aud && !(await audienceIds(aud, userId)).length) continue; // a post for some users only
    add({ key: `post:${p.id}`, dismiss: [`post:${p.id}`], kind: "post", tag: "עדכון מערכת", title: p.title, body: p.body || "", href: p.url || undefined, cta: p.url ? "לפרטים" : undefined, icon: p.icon || "bell", at: p.created_at });
  }

  // a new studio level (each level once)
  const { userLevel } = await import("./levels");
  const lv = await userLevel(userId);
  if (lv.index >= 1) add({ key: `level:${lv.index}`, dismiss: [`level:${lv.index}`], kind: "level", tag: "עלית דרגה!", title: lv.name, body: lv.next ? `עוד ${lv.next.left} כרטיסים, והיצור שלך יגדל ל${lv.next.name}.` : "הגעת לדרגה הגבוהה ביותר בסטודיו. אגדה!", href: "/account#level", cta: "לדרגה שלי", icon: lv.icon });
  if (lv.stars >= 1) add({ key: `star:${lv.stars}`, dismiss: [`star:${lv.stars}`], kind: "level", tag: "כוכב חדש!", title: lv.stars === 1 ? "כוכב השיתוף הראשון" : lv.stars === 2 ? "שני כוכבי שיתוף" : "שלושה כוכבי שיתוף", body: lv.nextAt ? `תודה ששיתפת כרטיסים לספרייה. עוד ${lv.left} שיתופים לכוכב הבא.` : "שיתפת 10 כרטיסים לספרייה ואספת את כל הכוכבים. תודה!", href: "/account#level", cta: "לדרגה שלי", icon: "star" });
  // 2. new episodes on my cards
  const eps = await q(`select meta->>'card' as card, max(meta->>'title') as title, count(*)::int as rounds, max(ts) as at from events
    where user_id=$1 and type='card_done' and meta->>'follow'='true' and ts > now() - interval '${DAYS} days' group by 1`, [userId]);
  for (const e of eps) {
    if (!e.card) continue;
    const k = `ep:${e.card}:${new Date(e.at).toISOString().slice(0, 10)}`;
    add({ key: k, dismiss: [k], kind: "episode", tag: "פרק חדש בכרטיס שלך", title: e.title || "הכרטיס שלך", body: "נכנסו פרקים חדשים, והכרטיס כבר התעדכן בנגן.", href: `/cards/${e.card}`, cta: "לכרטיס", img: `/api/img/cover/${e.card}`, at: e.at });
  }

  // 3. requests of mine that someone filled
  for (const r of await q(`select r.id, r.text, r.done_entry, r.done_at, l.title from library_requests r join library l on l.id=r.done_entry
      where r.user_id=$1 and r.done_at > now() - interval '${DAYS} days' and not l.hidden`, [userId]))
    add({ key: `req:${r.id}`, dismiss: [`req:${r.id}`], kind: "request", tag: "הבקשה שלך התמלאה", title: r.title, body: `ביקשת "${r.text}", ומישהו הכין את זה.`, href: `/c/${r.done_entry}`, cta: "להוסיף ל-Yoto", img: `/api/img/library/${r.done_entry}`, at: r.done_at });

  // 4. what happened to cards I shared, this week
  const week = Math.floor(Date.now() / (7 * 864e5));
  for (const a of await q(`select l.id, l.title,
      (select count(distinct e.user_id)::int from events e where e.type='library_add' and e.meta->>'entry'=l.id and e.user_id<>$1 and e.ts > now() - interval '7 days') as adds,
      (select count(*)::int from library_likes k where k.entry_id=l.id and k.user_id<>$1 and k.created_at > now() - interval '7 days') as likes
      from library l where l.owner=$1 and not l.hidden`, [userId])) {
    if (!n(a.adds) && !n(a.likes)) continue;
    const parts = [n(a.adds) ? (n(a.adds) === 1 ? "משפחה אחת הוסיפה אותו" : `${n(a.adds)} משפחות הוסיפו אותו`) : "", n(a.likes) ? (n(a.likes) === 1 ? "לב אחד" : `${n(a.likes)} לבבות`) : ""].filter(Boolean);
    const k = `act:${a.id}:${week}`;
    add({ key: k, dismiss: [k], kind: "activity", tag: "הכרטיס ששיתפת", title: a.title, body: `השבוע: ${parts.join(" ו-")}.`, href: `/c/${a.id}`, cta: "לכרטיס", icon: "heart" });
  }

  const ownIds = new Set((await q("select id from library where owner=$1", [userId])).map((r) => r.id as string));
  // invite the family: for someone with their own Yoto and no family yet
  if (!gone.has("family") && !out.some((x) => x.href === "/account#family")) {
    const { familyOf, yotoUserOf } = await import("./family");
    const own = (await yotoUserOf(userId)) === userId && !!(await one("select 1 from yoto_tokens where user_id=$1 and refresh_token is not null", [userId]));
    if (own && !(await familyOf(userId))) out.push({ key: "family", dismiss: ["family"], kind: "family", tag: "חשבון משפחתי", title: "מזמינים את המשפחה", body: "בן/בת זוג, סבא וסבתא יכולים ליצור כרטיסים שעולים ישר לנגן שלכם, בלי לחבר Yoto בעצמם.", href: "/account#family", cta: "להזמין", icon: "grandma" });
  }
  // 5. new in the library (not mine, not added yet, the user's language)
  const mine = new Set((await q(`select distinct meta->>'entry' as e from events where user_id=$1 and type='library_add'`, [userId])).map((r) => r.e));
  // same rule as the "new" badge in the library: the 5 newest, for a week from when they were added (or from sign-up, for someone new)
  const joined = +new Date((await one("select created_at from users where id=$1", [userId]))?.created_at || 0);
  const lib = (await q(`select id, title, about, tracks, preview, created_at from library where not hidden order by created_at desc limit 40`))
    .filter((e) => !(abroad && isHebrewContent({ title: e.title, tracks: parse(e.tracks), preview: parse(e.preview) }))).slice(0, 5)
    .filter((e) => Date.now() - Math.max(+new Date(e.created_at), joined) < 7 * 864e5)
    .filter((e) => !mine.has(e.id) && !gone.has(`lib:${e.id}`) && !ownIds.has(e.id));
  const count = (e: any) => (parse(e.tracks).length || parse(e.preview).length);
  if (lib.length >= 3) {
    out.push({ key: `libs:${lib[0].id}`, dismiss: lib.map((e) => `lib:${e.id}`), kind: "libraries", tag: "חדש בספרייה", title: `${lib.length} כרטיסים חדשים בספרייה`, body: lib.slice(0, 3).map((e) => e.title).join(" · ") + (lib.length > 3 ? " ועוד" : ""), href: "/library", cta: "לראות את כולם", imgs: lib.slice(0, 4).map((e) => `/api/img/library/${e.id}`), at: lib[0].created_at });
  } else for (const e of lib) {
    const t = count(e);
    out.push({ key: `lib:${e.id}`, dismiss: [`lib:${e.id}`], kind: "library", tag: "חדש בספרייה", title: e.title, body: e.about || (t ? `${t} רצועות, מוכן להוספה בלחיצה.` : "מוכן להוספה בלחיצה."), href: `/c/${e.id}`, cta: "להוסיף ל-Yoto", img: `/api/img/library/${e.id}`, at: e.created_at });
  }

  // nothing new: a few picks from the library (and a hello for someone who has no card yet)
  if (!out.filter((x) => x.kind !== "family" && x.kind !== "level").length) {
    const hasCard = await one("select 1 from cards where user_id=$1 and status='done' limit 1", [userId]);
    if (!hasCard && !gone.has("welcome")) out.push({ key: "welcome", dismiss: ["welcome"], kind: "welcome", tag: "ברוכים הבאים", title: "הכרטיס הראשון שלכם", body: "מדביקים קישור לפודקאסט, לסיפורים או לשירים, ואנחנו מורידים, מעלים ל-Yoto ומציירים אייקונים וכריכה.", href: "/new", cta: "ליצור כרטיס", icon: "sparkle" });
    const picks = (await q(`select id, title, about, tracks, preview from library where not hidden and owner<>$1 order by pick desc, likes desc, adds desc limit 40`, [userId]))
      .filter((e) => !mine.has(e.id) && !gone.has(`rec:${e.id}`) && !(abroad && isHebrewContent({ title: e.title, tracks: parse(e.tracks), preview: parse(e.preview) }))).slice(0, 3);
    for (const e of picks) out.push({ key: `rec:${e.id}`, dismiss: [`rec:${e.id}`], kind: "rec", tag: "אולי תאהבו", title: e.title, body: e.about || `${count(e)} רצועות, מוכן להוספה בלחיצה.`, href: `/c/${e.id}`, cta: "להוסיף ל-Yoto", img: `/api/img/library/${e.id}` });
  }
  const order = { post: 0, episode: 1, request: 2, activity: 3, libraries: 4, library: 4, family: 5, welcome: 5, rec: 6, level: 1 } as const;
  return out.sort((a, b) => order[a.kind] - order[b.kind]).slice(0, 8);
}

export async function dismiss(userId: string, keys: string[]) {
  for (const k of keys.slice(0, 40)) await q("insert into feed_dismiss(user_id, key) values($1,$2) on conflict do nothing", [userId, String(k).slice(0, 80)]);
}
