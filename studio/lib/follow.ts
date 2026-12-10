import { q, one, newId } from "./db";
import { resolveSource, isYouTube } from "./sources";
import * as yoto from "./yoto";

/**
 * Cards that follow a podcast: once a day the card's podcast feeds are read again, new episodes are added
 * to the same card, and the card is saved again on Yoto (same card id, so it updates on the player).
 */
const MAX_TRACKS = 100;

/** The podcast sources behind a card (the only ones that can bring new episodes). */
export async function followableSources(cardId: string) {
  const c = await one("select job_id, idx from cards where id=$1", [cardId]);
  if (!c) return [];
  return q(`select distinct s.* from sources s join items i on i.source_id=s.id
    where i.job_id=$1 and i.card_idx=$2 and i.included and s.kind='online' and s.label like 'פודקאסט%'`, [c.job_id, c.idx]);
}

export async function setFollow(userId: string, cardId: string, on: boolean) {
  const c = await one("select id from cards where id=$1 and user_id=$2 and status='done'", [cardId, userId]);
  if (!c) throw new Error("הכרטיס לא נמצא");
  if (on && !(await followableSources(cardId)).length) throw new Error("אפשר לעקוב רק אחרי כרטיס שנוצר מפודקאסט");
  await q("update cards set follow=$2, follow_checked=$3 where id=$1", [cardId, on, on ? Date.now() : 0]);
}

/** Looks for new episodes of one followed card. Returns how many were added (they then upload as usual). */
export async function checkCard(cardId: string): Promise<number> {
  const c = await one("select * from cards where id=$1 and follow and status='done'", [cardId]);
  if (!c) return 0;
  await q("update cards set follow_checked=$2 where id=$1", [cardId, Date.now()]);
  if (!(await yoto.isConnected(c.user_id))) return 0;
  const have = await q("select url, title from items where job_id=$1 and card_idx=$2", [c.job_id, c.idx]);
  const urls = new Set(have.map((r) => String(r.url)));
  const titles = new Set(have.map((r) => String(r.title).trim()));
  const count = Number((await one("select count(*)::int as n from items where job_id=$1 and card_idx=$2 and included and status='ready'", [c.job_id, c.idx]))?.n || 0);
  let room = MAX_TRACKS - count;
  let pos = Number((await one("select coalesce(max(pos),0) as m from items where job_id=$1", [c.job_id]))?.m || 0);
  let added = 0;
  for (const s of await followableSources(cardId)) {
    if (room <= 0 || isYouTube(s.url)) break;
    let found: { title: string; url: string; duration: number; bytes: number }[] = [];
    try { const r = await resolveSource(s.url); if (r.kind === "online") found = r.items; } catch (e) { console.error("follow resolve", s.url, e); continue; }
    // feeds list the newest first: take the new ones, oldest of them first, so the card stays in order
    const skip = (await import("./partners")).partnerByFeed(s.url)?.skip;
    const fresh = found.filter((x) => !urls.has(x.url) && !titles.has(x.title.trim()) && !(skip && skip.test(x.title))).slice(0, room).reverse();
    for (const x of fresh) {
      await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,bytes,included,status)
               values($1,$2,$3,$4,$5,$6,$7,'online',$8,$9,true,'pending')`,
        [newId("i_"), c.job_id, s.id, ++pos, c.idx, x.title, x.url, Math.round(x.duration || 0), x.bytes || 0]);
      urls.add(x.url); added++; room--;
    }
  }
  if (added) {
    await q("update cards set status='planned', follow_added=coalesce(follow_added,0)+$2 where id=$1", [cardId, added]);
    await q("update jobs set status='processing', updated_at=now(), last_tick=0 where id=$1", [c.job_id]);
  }
  return added;
}

/** The daily round: every followed card that wasn't checked in the last 20 hours. */
export async function dueCards(limit = 40) {
  return q("select id, job_id from cards where follow and status='done' and coalesce(follow_checked,0) < $1 order by follow_checked limit $2", [Date.now() - 20 * 3600_000, limit]);
}
