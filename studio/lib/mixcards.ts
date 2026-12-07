import { q, one, newId } from "./db";
import { LIMITS, YotoAuthError } from "./yoto";

/**
 * Mixes: one new card made of tracks picked from the user's own cards (a bedtime card with a story from here and a song from there).
 * Nothing is uploaded again: the tracks already live in the user's Yoto, so the new card points at the same audio.
 * A mix stays private: it is never offered to the library.
 */
export const MIX_MAX = LIMITS.tracks;

type Src = { id: string; title: string; tracks: { id: string; title: string; duration: number; icon: string | null }[] };

/** Cards whose tracks can go into a mix: the user's own finished cards in the Yoto account they upload to now. */
async function ownCards(userId: string) {
  const { yotoUserOf } = await import("./family");
  const owner = await yotoUserOf(userId);
  return q(`select c.id, c.title, c.job_id, c.idx from cards c
            where c.user_id=$1 and c.status='done' and c.yoto_card_id is not null and (c.yoto_user is null or c.yoto_user=$2)
            order by c.created_at desc limit 200`, [userId, owner]);
}

export async function mixSources(userId: string): Promise<Src[]> {
  const cards = await ownCards(userId);
  const out: Src[] = [];
  for (const c of cards) {
    const tracks = await q(`select id, title, duration, icon from items where job_id=$1 and card_idx=$2 and included and status='ready' and sha is not null order by pos`, [c.job_id, c.idx]);
    if (tracks.length) out.push({ id: c.id, title: c.title, tracks: tracks.map((t) => ({ id: t.id, title: t.title, duration: Number(t.duration || 0), icon: t.icon || null })) });
  }
  return out;
}

/** Makes the mix in the user's Yoto. Returns the new card's id. */
export async function createMix(userId: string, title: string, itemIds: string[]) {
  title = String(title || "").trim().slice(0, 80);
  if (!title) throw new Error("צריך שם למיקס");
  const ids = [...new Set((Array.isArray(itemIds) ? itemIds : []).map(String))];
  if (ids.length < 2) throw new Error("בוחרים לפחות שתי רצועות");
  if (ids.length > MIX_MAX) throw new Error(`בכרטיס אחד יש מקום עד ${MIX_MAX} רצועות`);
  const allowed = new Map<string, { job_id: string; idx: number }>((await ownCards(userId)).map((c) => [`${c.job_id}:${c.idx}`, c as any]));
  const rows = await q(`select id, job_id, card_idx, title, url, kind, duration, bytes, sha, info, icon from items
                        where id = any($1) and included and status='ready' and sha is not null`, [ids]);
  const byId = new Map(rows.filter((r) => allowed.has(`${r.job_id}:${r.card_idx}`)).map((r) => [r.id, r]));
  const picked = ids.map((i) => byId.get(i)).filter(Boolean) as any[];
  if (picked.length !== ids.length) throw new Error("חלק מהרצועות כבר לא זמינות. רעננו את העמוד ונסו שוב.");
  const seconds = picked.reduce((a, r) => a + Number(r.duration || 0), 0);
  if (seconds > LIMITS.seconds) throw new Error(`המיקס ארוך מדי: בכרטיס אחד נכנסות עד ${LIMITS.seconds / 3600} שעות`);

  const jobId = newId("j_"), cardId = newId("c_");
  await q("insert into jobs(id,user_id,title,status,mix) values($1,$2,$3,'done',true)", [jobId, userId, title]);
  const items: { id: string; title: string; sha: string; info: any; icon: string | null }[] = [];
  for (const [i, r] of picked.entries()) {
    const id = newId("i_");
    const info = typeof r.info === "string" ? JSON.parse(r.info) : r.info;
    await q(`insert into items(id,job_id,pos,card_idx,title,url,kind,duration,bytes,included,status,sha,info,icon)
             values($1,$2,$3,0,$4,$5,$6,$7,$8,true,'ready',$9,$10,$11)`,
      [id, jobId, i + 1, r.title, r.url, r.kind, Number(r.duration || 0), Number(r.bytes || 0), r.sha, JSON.stringify(info), r.icon]);
    items.push({ id, title: r.title, sha: r.sha, info, icon: r.icon });
  }
  const { yotoUserOf } = await import("./family");
  await q("insert into cards(id,job_id,user_id,idx,title,status,yoto_user) values($1,$2,$3,0,$4,'processing',$5)", [cardId, jobId, userId, title, await yotoUserOf(userId)]);
  try {
    const { publishCard } = await import("./publish");
    await publishCard(userId, { id: cardId, title, theme: null, photo: null, exact_cover: false, yoto_card_id: null }, items);
  } catch (e) {
    await q("delete from jobs where id=$1", [jobId]);
    if (e instanceof YotoAuthError) throw e;
    console.error("mix", e);
    throw new Error("יצירת הכרטיס ב-Yoto נכשלה. נסו שוב בעוד רגע.");
  }
  return cardId;
}

export async function isMix(cardId: string) {
  return !!(await one("select 1 from cards c join jobs j on j.id=c.job_id where c.id=$1 and j.mix", [cardId]));
}
