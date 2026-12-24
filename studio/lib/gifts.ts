import { q, one, newId } from "./db";
import * as yoto from "./yoto";
import { notify, notifyAdmins } from "./push";

/**
 * Private sharing for a request (Yotam, 24 Dec 2026): someone who has the requested card in their own account sends
 * it straight to the people who asked for it (the request's author and its "me too" voters), without it ever going
 * to the public library. Each person gets an offer (table card_gifts) and adds it to their own account themselves.
 *
 * The audio is copied from the sender's own Yoto card (like a library add, "yotocopy:"), so nothing is fetched from the
 * source again. The copy is marked no_library: the receiver can't publish someone else's card to the library.
 * Never shareable this way: cards brought in from someone's Yoto (the cards rule), cards someone shared with the
 * sender, mixes, cards with YouTube, cards that aren't finished, and anything on the blocked list. Recordings and
 * files from the device need the sender's confirmation that they're theirs to share.
 */

const first = (n: any) => String(n || "").trim().split(/\s+/)[0] || "מישהו";

/** The sender's cards that can be sent privately, with what each holds. */
export async function giftableCards(userId: string) {
  const rows = await q(`select c.id, c.title, c.yoto_card_id,
      (select count(*)::int from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and i.status='ready') as n,
      (select count(*)::int from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and i.status='ready' and i.url like 'blob:%') as own,
      (select count(*)::int from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and (i.kind='youtube' or i.url ~* 'youtube\\.com|youtu\\.be')) as yt
    from cards c join jobs j on j.id=c.job_id
    where c.user_id=$1 and c.status='done' and c.yoto_card_id is not null and c.shared_from is null and not coalesce(c.no_library,false)
      and not coalesce(j.imported,false) and not coalesce(j.mix,false)
    order by c.created_at desc limit 200`, [userId]).catch(() => []);
  return rows.filter((r: any) => r.n > 0 && !r.yt).map((r: any) => ({ id: r.id as string, title: r.title as string, tracks: r.n as number, own: r.own > 0 }));
}

/** Offers one of the sender's cards to everyone who asked for this request. Returns how many people got it. */
export async function offerForRequest(fromUser: string, requestId: string, cardId: string, ownOk: boolean) {
  const r = await one("select id, user_id, text, done_entry, done_private from library_requests where id=$1", [requestId]);
  if (!r) throw new Error("הבקשה כבר לא קיימת");
  if (r.user_id === fromUser) throw new Error("זו הבקשה שלך");
  const card = (await giftableCards(fromUser)).find((c) => c.id === cardId);
  if (!card) throw new Error("את הכרטיס הזה אי אפשר לשלוח: הוא צריך להיות כרטיס שיצרתם בעצמכם באתר, גמור, בלי יוטיוב.");
  if (card.own && !ownOk) throw new Error("בכרטיס יש הקלטות או קבצים מהמכשיר: כדי לשלוח אותו צריך לאשר שהם שלכם ושמותר לשתף אותם.");
  { const { isBlockedUrl, isBlockedName, BlockedError } = await import("./blocked");
    const items = await q("select i.title, i.url from items i join cards c on c.job_id=i.job_id and c.idx=i.card_idx where c.id=$1 and i.included", [cardId]);
    if (isBlockedName(card.title) || items.some((i: any) => isBlockedUrl(i.url) || isBlockedName(i.title))) throw new BlockedError(); }
  if (!(await yoto.isConnected(fromUser))) throw new Error("כדי לשלוח כרטיס צריך שחשבון ה-Yoto שלכם יהיה מחובר: ממנו הם מקבלים את השמע.");
  const people = (await q(`select distinct x.u from (select $2::text as u union select user_id from request_votes where request_id=$1) x where x.u<>$3`, [requestId, r.user_id, fromUser])).map((x: any) => x.u as string);
  const sender = first((await one("select name from users where id=$1", [fromUser]))?.name);
  let sent = 0;
  for (const to of people) {
    const id = newId("g_");
    const ins = await one("insert into card_gifts(id, from_user, to_user, card_id, request_id, title) values($1,$2,$3,$4,$5,$6) on conflict (card_id, to_user) do nothing returning id", [id, fromUser, to, cardId, requestId, card.title]);
    if (!ins) continue;
    sent++;
    await q("insert into user_msgs(user_id, kind, text, entry_id, entry_title) values($1,'gift',$2,$3,$4)", [to, `${sender} שלח/ה לך את הכרטיס, בעקבות הבקשה "${r.text}". הוא נשלח רק אליך ולא עלה לספרייה.`, id, card.title]).catch(() => {});
    await notify(to, { title: "🎁 שלחו לך כרטיס!", body: `${sender} שלח/ה לך את "${card.title}" (הבקשה: ${r.text})`, url: `/gift/${id}`, tag: `gift-${id}` }).catch(() => {});
  }
  if (sent && !r.done_entry) await q("update library_requests set done_private=true, done_by=$2, done_at=now() where id=$1", [requestId, fromUser]);
  if (sent) await notifyAdmins({ title: "🎁 כרטיס נשלח באופן פרטי", body: `${sender} שלח/ה את "${card.title}" ל-${sent} שביקשו (הבקשה: ${r.text})`, url: "/library#requests" }).catch(() => {});
  return sent;
}

/** An offer as the receiver sees it. */
export async function giftFor(userId: string, giftId: string) {
  const g = await one(`select g.*, u.name as from_name from card_gifts g left join users u on u.id=g.from_user where g.id=$1 and g.to_user=$2`, [giftId, userId]);
  if (!g) return null;
  const tracks = await q(`select i.title from items i join cards c on c.job_id=i.job_id and c.idx=i.card_idx where c.id=$1 and i.included and i.status='ready' order by i.pos`, [g.card_id]);
  const req = g.request_id ? await one("select text from library_requests where id=$1", [g.request_id]) : null;
  return { id: g.id as string, title: g.title as string, from: first(g.from_name), status: g.status as string, jobId: g.job_id as string | null, request: (req?.text as string) || null, tracks: tracks.map((t: any) => t.title as string), cardId: g.card_id as string };
}

/** The receiver takes the card: a new card in their account, its audio copied from the sender's Yoto card. */
export async function acceptGift(userId: string, giftId: string) {
  const g = await one("select * from card_gifts where id=$1 and to_user=$2", [giftId, userId]);
  if (!g) throw new Error("ההצעה לא נמצאה");
  if (g.status === "accepted" && g.job_id) return g.job_id as string;
  if (g.status === "declined") throw new Error("ההצעה הזאת בוטלה");
  const card = await one("select * from cards where id=$1 and user_id=$2 and status='done'", [g.card_id, g.from_user]);
  if (!card?.yoto_card_id) throw new Error("הכרטיס כבר לא זמין אצל מי ששלח אותו");
  if (!(await yoto.isConnected(g.from_user))) throw new Error("החשבון של מי ששלח את הכרטיס לא מחובר כרגע ל-Yoto, אז אי אפשר להעתיק ממנו. נסו שוב מאוחר יותר.");
  const tracks = await yoto.playableTracks(g.from_user, card.yoto_card_id).catch(() => { throw new Error("לא הצלחתי להגיע כרגע לכרטיס של מי ששלח אותו ב-Yoto. נסו שוב בעוד כמה דקות."); });
  if (!tracks.length) throw new Error("הכרטיס המקורי ריק");
  const orig = await q("select title, icon, duration from items where job_id=$1 and card_idx=$2 and included and status='ready' order by pos", [card.job_id, card.idx]);
  const sender = first((await one("select name from users where id=$1", [g.from_user]))?.name);
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, card.title]);
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, `gift:${giftId}`, `נשלח על ידי ${sender}`]);
  for (const [i, t] of tracks.entries()) {
    const o = orig[i] || {};
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon)
             values($1,$2,$3,$4,0,$5,$6,'online',$7,true,'pending',$8)`,
      [newId("i_"), jobId, sid, i + 1, (o.title || t.title || `רצועה ${i + 1}`).slice(0, 120), `yotocopy:${g.from_user}:${card.yoto_card_id}:${i}`, Math.round(t.duration || o.duration || 0), o.icon || null]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme,photo,exact_cover,no_library) values($1,$2,$3,0,$4,$5,$6,true,true)",
    [newId("c_"), jobId, userId, card.title, card.theme, card.photo]);
  await q("update card_gifts set status='accepted', job_id=$2, done_at=now() where id=$1", [giftId, jobId]);
  await q("update user_msgs set read_at=now() where user_id=$1 and kind='gift' and entry_id=$2 and read_at is null", [userId, giftId]).catch(() => {});
  const me = first((await one("select name from users where id=$1", [userId]))?.name);
  await notify(g.from_user, { title: "💛 הכרטיס ששלחת התקבל", body: `${me} הוסיף/ה את "${card.title}" לחשבון שלו/ה. תודה!`, url: "/library#requests", tag: `gift-ok-${giftId}` }).catch(() => {});
  return jobId;
}

export async function declineGift(userId: string, giftId: string) {
  await q("update card_gifts set status='declined', done_at=now() where id=$1 and to_user=$2 and status='offered'", [giftId, userId]);
  await q("update user_msgs set read_at=now() where user_id=$1 and kind='gift' and entry_id=$2 and read_at is null", [userId, giftId]).catch(() => {});
}

/** The receiver's open offers, for the home page and the account. */
export async function myGifts(userId: string) {
  const rows = await q(`select g.id, g.title, g.status, g.job_id, u.name from card_gifts g left join users u on u.id=g.from_user where g.to_user=$1 order by g.created_at desc limit 30`, [userId]).catch(() => []);
  return rows.map((r: any) => ({ id: r.id as string, title: r.title as string, status: r.status as string, jobId: r.job_id as string | null, from: first(r.name) }));
}
