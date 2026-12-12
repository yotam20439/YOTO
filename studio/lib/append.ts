import { q, one, newId } from "./db";
import { resolveSource, isYouTube } from "./sources";
import * as yoto from "./yoto";

/**
 * Adding tracks to a card that already exists: links are read first (preview), the user picks what to add,
 * then the picked tracks (and any uploaded files) join the end of the same card, upload as usual,
 * and the card is saved again on Yoto with the same card id, so it updates on the player.
 */
const MAX_TRACKS = 100;
export type Found = { title: string; url: string; duration: number; bytes: number; from: string };

async function ownCard(userId: string, cardId: string) {
  // in a family account any family member can add to the family's cards (they all live in the same Yoto)
  const { familyIds, wrongYoto } = await import("./family");
  const c = await one("select * from cards where id=$1 and user_id = any($2) and status='done'", [cardId, await familyIds(userId)]);
  if (!c) throw new Error("אפשר להוסיף רצועות רק לכרטיס מוכן שלך או של המשפחה");
  const wrong = await wrongYoto(userId, c);
  if (wrong) throw new Error(wrong);
  return c;
}

async function room(c: any) {
  const n = Number((await one("select count(*)::int as n from items where job_id=$1 and card_idx=$2 and included and status not in ('skipped','error')", [c.job_id, c.idx]))?.n || 0);
  return MAX_TRACKS - n;
}

/** Reads the links: every track found, minus ones already on the card. */
export async function previewLinks(userId: string, cardId: string, links: string[]) {
  const c = await ownCard(userId, cardId);
  const have = new Set((await q("select url from items where job_id=$1 and card_idx=$2 and included", [c.job_id, c.idx])).map((r) => String(r.url).split("?")[0]));
  const found: Found[] = [], notes: string[] = [];
  for (const url of links.slice(0, 10)) {
    if (isYouTube(url)) { notes.push(`${url}: את התוכן מיוטיוב אי אפשר להוריד דרך האתר`); continue; }
    try {
      const r = await resolveSource(url);
      if (r.kind !== "online" || !r.items.length) { notes.push(`${url}: ${(r as any).note || "לא נמצאו קבצי שמע"}`); continue; }
      for (const x of r.items) if (!have.has(String(x.url).split("?")[0])) found.push({ ...x, from: r.label || url });
    } catch (e: any) { notes.push(`${url}: ${String(e?.message || e).slice(0, 120)}`); }
  }
  return { found: found.slice(0, 300), notes, room: await room(c) };
}

/** Adds the chosen tracks and files to the end of the card and starts the upload. */
export async function appendToCard(userId: string, cardId: string, picked: Found[], files: { pathname: string; name: string; size: number }[]) {
  const c = await ownCard(userId, cardId);
  if (await (await import("./yoto-import")).isImported(cardId)) throw new (await import("./publish")).FromYotoLocked();
  if (!(await yoto.isConnected(userId))) throw new Error("צריך לחבר קודם את חשבון ה-Yoto");
  const items = [
    ...picked.filter((x) => /^https?:\/\//i.test(x.url) && !isYouTube(x.url)).map((x) => ({ title: String(x.title || "רצועה").slice(0, 120), url: x.url, duration: Math.round(Number(x.duration) || 0), bytes: Number(x.bytes) || 0, from: String(x.from || "קישור").slice(0, 120) })),
    ...files.filter((f) => f.pathname.startsWith(`u/${userId}/`)).map((f) => ({ title: String(f.name || "רצועה").replace(/\.[a-z0-9]{2,4}$/i, "").replace(/_+/g, " ").trim().slice(0, 120) || "רצועה", url: `blob:${f.pathname}`, duration: 0, bytes: Number(f.size) || 0, from: "קבצים מהמכשיר" })),
  ];
  if (!items.length) throw new Error("לא נבחרו רצועות להוספה");
  const left = await room(c);
  if (items.length > left) throw new Error(left > 0 ? `בכרטיס נשאר מקום ל-${left} רצועות בלבד (עד ${MAX_TRACKS} בכרטיס)` : `הכרטיס כבר מלא (${MAX_TRACKS} רצועות)`);
  const sources = new Map<string, string>();
  let pos = Number((await one("select coalesce(max(pos),0) as m from items where job_id=$1", [c.job_id]))?.m || 0);
  for (const x of items) {
    let sid = sources.get(x.from);
    if (!sid) {
      sid = newId("s_");
      await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, c.job_id, x.url.startsWith("blob:") ? "upload" : x.url, x.from]);
      sources.set(x.from, sid);
    }
    const tooLong = x.duration > yoto.LIMITS.trackSeconds - 30;
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,bytes,included,status,error)
             values($1,$2,$3,$4,$5,$6,$7,'online',$8,$9,$10,$11,$12)`,
      [newId("i_"), c.job_id, sid, ++pos, c.idx, x.title, x.url, x.duration, x.bytes, !tooLong, tooLong ? "skipped" : "pending", tooLong ? "ארוך משעה – יותר מדי לרצועה אחת ב-Yoto" : ""]);
  }
  await q("update cards set status='planned' where id=$1", [cardId]);
  await q("update jobs set status='processing', updated_at=now(), last_tick=0 where id=$1", [c.job_id]);
  return { added: items.length, jobId: c.job_id as string };
}
