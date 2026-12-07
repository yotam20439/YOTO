import { q, one } from "./db";

/**
 * A one-time nudge on the site: a family that made a card of their own (recordings, files from the device)
 * and never shared it is asked whether they'd like to share it with the community.
 * "Later" asks again in two weeks; "no" never again. Nothing happens without them opening the card and confirming.
 */
const key = (userId: string) => `ownask_${userId}`;
const LATER_MS = 14 * 86400_000;

export async function ownCardsToShare(userId: string) {
  return q(`select c.id, c.title, (select count(*)::int from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and i.status='ready' and i.url like 'blob:%') as own
            from cards c join jobs j on j.id=c.job_id
            where c.user_id=$1 and c.status='done' and not j.mix
              and not exists (select 1 from library l where l.source_card=c.id and not l.hidden)
              and exists (select 1 from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and i.status='ready' and i.url like 'blob:%')
              and not exists (select 1 from items i where i.job_id=c.job_id and i.card_idx=c.idx and i.included and (i.kind='youtube' or i.url like '%youtu%'))
            order by c.created_at desc limit 6`, [userId]);
}

export async function shouldAskOwn(userId: string) {
  const until = Number((await one("select v from kv where k=$1", [key(userId)]))?.v || 0);
  if (until > Date.now()) return [];
  return ownCardsToShare(userId);
}

export async function answerOwn(userId: string, act: "later" | "no") {
  const until = act === "no" ? 9e15 : Date.now() + LATER_MS;
  await q("insert into kv(k,v) values($1,$2) on conflict (k) do update set v=$2", [key(userId), until]);
}
