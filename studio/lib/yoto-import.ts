import { q, one, newId } from "./db";
import * as yoto from "./yoto";
import { familyIds, yotoUserOf } from "./family";
import { grab, storeIcon } from "./library";

/**
 * Cards the user already made in Yoto (Make Your Own), brought into "my cards" so they can be edited here.
 * Nothing is downloaded or uploaded again: each track keeps pointing at the audio Yoto already holds (yoto:#sha),
 * and saving an edit rewrites the same card in Yoto. The cover is kept exactly as it was.
 */

export type YotoCardInfo = { cardId: string; title: string; cover: string | null; tracks: number; ok: boolean; reason?: string; imported: boolean };

const MAX_TRACKS = 100;
const ICON_ID = /^[\w-]{4,80}$/;

type Track = { title: string; sha: string; info: any; icon: string | null; duration: number };

/** One Yoto card as a flat list of tracks (a chapter with several tracks becomes several tracks). */
function flatten(c: any): { tracks: Track[]; reason?: string } {
  const tracks: Track[] = [];
  for (const ch of c?.content?.chapters || []) {
    const list: any[] = ch.tracks || [];
    for (const [k, t] of list.entries()) {
      const m = String(t.trackUrl || "").match(/^yoto:#(.+)$/);
      if (!m) return { tracks: [], reason: "יש בו רצועות שמושמעות מקישור חיצוני (סטרימינג), ואותן אי אפשר לערוך כאן" };
      const raw = String(t.display?.icon16x16 || ch.display?.icon16x16 || "");
      const iconId = raw.startsWith("yoto:#") ? raw.slice(6) : "";
      const title = (list.length === 1 ? ch.title || t.title : t.title || `${ch.title || "רצועה"} ${k + 1}`) || `רצועה ${tracks.length + 1}`;
      tracks.push({
        title: String(title).slice(0, 120), sha: m[1], icon: ICON_ID.test(iconId) ? `y:${iconId}` : null, duration: Math.round(Number(t.duration || 0)),
        info: { duration: t.duration, fileSize: t.fileSize, channels: t.channels, format: t.format },
      });
    }
  }
  if (!tracks.length) return { tracks, reason: "אין בו רצועות" };
  if (tracks.length > MAX_TRACKS) return { tracks: [], reason: `יש בו יותר מ-${MAX_TRACKS} רצועות` };
  return { tracks };
}

/**
 * Icons: an official Yoto icon stays a reference to it (y:id). An icon the user drew or uploaded in Yoto isn't public,
 * so we keep a copy of its picture (p:id) to show it here; saving the card sends that same picture back.
 */
function iconResolver(userId: string) {
  const cache = new Map<string, Promise<string | null>>();
  let mine: Promise<Map<string, string>> | null = null;
  return (ref: string | null): Promise<string | null> => {
    if (!ref || !ref.startsWith("y:")) return Promise.resolve(ref);
    if (!cache.has(ref)) cache.set(ref, (async () => {
      const id = ref.slice(2);
      if (await one("select 1 from yoto_icons where media_id=$1", [id]).catch(() => null)) return ref;
      mine ||= yoto.myIcons(userId).catch(() => new Map());
      const url = (await mine).get(id);
      const png = url ? await grab(url) : null;
      return png ? await storeIcon(png) : ref;
    })());
    return cache.get(ref)!;
  };
}
async function resolveIcons(tracks: Track[], resolve: (r: string | null) => Promise<string | null>) {
  for (const t of tracks) t.icon = await resolve(t.icon);
  return tracks;
}

/** Yoto card ids that are already cards on the site (this user's, or anyone's in the same family). */
async function knownYotoIds(userId: string): Promise<Set<string>> {
  const ids = await familyIds(userId);
  const owner = await yotoUserOf(userId);
  const rows = await q("select yoto_card_id from cards where yoto_card_id is not null and (user_id = any($1::text[]) or yoto_user=$2)", [ids, owner]);
  return new Set(rows.map((r) => r.yoto_card_id as string));
}

async function pool<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
  return out;
}

/** Every Make-Your-Own card in the user's Yoto account, and whether it can come in. */
export async function listYotoCards(userId: string): Promise<YotoCardInfo[]> {
  const mine = await yoto.listMine(userId);
  const known = await knownYotoIds(userId);
  return pool(mine, 5, async (m) => {
    if (known.has(m.cardId)) return { cardId: m.cardId, title: m.title, cover: m.cover || null, tracks: 0, ok: false, imported: true };
    try {
      const c = await yoto.getContent(userId, m.cardId);
      const f = flatten(c);
      return { cardId: m.cardId, title: c.title || m.title || "כרטיס בלי שם", cover: c.metadata?.cover?.imageL || m.cover || null, tracks: f.tracks.length, ok: !f.reason, reason: f.reason, imported: false };
    } catch (e: any) {
      if (e instanceof yoto.YotoAuthError) throw e;
      return { cardId: m.cardId, title: m.title, cover: m.cover || null, tracks: 0, ok: false, reason: "לא הצלחנו לקרוא את הכרטיס מ-Yoto", imported: false };
    }
  });
}

/** How many cards are waiting to be brought in (for the offer right after connecting Yoto). */
export async function countImportable(userId: string): Promise<number> {
  return (await listYotoCards(userId)).filter((c) => c.ok).length;
}

async function grabCover(url: string | null | undefined): Promise<string | null> {
  if (!url || !/^https?:\/\//.test(url)) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > 0 && b.length < 700_000 ? b.toString("base64") : null;
  } catch { return null; }
}

async function writeItems(jobId: string, tracks: Track[]) {
  await q("delete from items where job_id=$1", [jobId]);
  for (const [i, t] of tracks.entries()) {
    await q(`insert into items(id,job_id,pos,card_idx,title,url,kind,duration,included,status,sha,info,icon)
             values($1,$2,$3,0,$4,$5,'yoto',$6,true,'ready',$7,$8,$9)`,
      [newId("i_"), jobId, i + 1, t.title, `yoto:#${t.sha}`, t.duration, t.sha, JSON.stringify(t.info), t.icon]);
  }
}

/** Brings the chosen Yoto cards in as site cards. Returns the new card ids, and what could not come in. */
export async function importYotoCards(userId: string, yotoIds: string[]) {
  const known = await knownYotoIds(userId);
  const owner = await yotoUserOf(userId);
  const done: { id: string; title: string; yotoId: string }[] = [];
  const resolve = iconResolver(userId);
  const failed: { title: string; reason: string }[] = [];
  await pool([...new Set(yotoIds)].filter((x) => !known.has(x)).slice(0, 12), 4, async (yid) => {
    let c: any;
    try { c = await yoto.getContent(userId, yid); }
    catch (e: any) { if (e instanceof yoto.YotoAuthError) throw e; failed.push({ title: yid, reason: "לא הצלחנו לקרוא את הכרטיס מ-Yoto" }); return; }
    const title = String(c.title || "כרטיס בלי שם").slice(0, 80);
    const f = flatten(c);
    if (f.reason) { failed.push({ title, reason: f.reason }); return; }
    await resolveIcons(f.tracks, resolve);
    const cover = await grabCover(c.metadata?.cover?.imageL);
    const jobId = newId("j_"), cardId = newId("c_");
    await q("insert into jobs(id,user_id,title,status,imported) values($1,$2,$3,'done',true)", [jobId, userId, title]);
    await writeItems(jobId, f.tracks);
    await q(`insert into cards(id,job_id,user_id,idx,title,status,yoto_card_id,photo,exact_cover,cover_png,icons,updated_at,yoto_user)
             values($1,$2,$3,0,$4,'done',$5,$6,$7,$6,$8,$9,$10)`,
      [cardId, jobId, userId, title, yid, cover, !!cover, JSON.stringify(f.tracks.map((t) => t.icon)), Date.now(), owner]);
    done.push({ id: cardId, title, yotoId: yid });
  });
  return { done, failed };
}

/**
 * Sync: cards brought in earlier get Yoto's current version (if they were changed in the Yoto app),
 * so what the site shows matches the player. Cards deleted in Yoto are only counted, never removed here.
 */
export async function refreshImported(userId: string) {
  const rows = await q(`select c.id, c.title, c.job_id, c.yoto_card_id from cards c join jobs j on j.id=c.job_id
                        where c.user_id=$1 and j.imported and c.status='done' and c.yoto_card_id is not null`, [userId]);
  let updated = 0, missing = 0;
  const resolve = iconResolver(userId);
  await pool(rows, 4, async (r) => {
    let c: any;
    try { c = await yoto.getContent(userId, r.yoto_card_id); }
    catch (e: any) { if (e instanceof yoto.YotoAuthError) throw e; missing++; return; }
    if (!c?.content) { missing++; return; }
    const f = flatten(c);
    if (f.reason) return;
    await resolveIcons(f.tracks, resolve);
    const now = await q("select title, sha, icon from items where job_id=$1 and included and status='ready' order by pos", [r.job_id]);
    const sig = (xs: { title: string; sha: string | null; icon: string | null }[]) => xs.map((x) => `${x.title}|${x.sha}|${x.icon || ""}`).join("\n");
    const title = String(c.title || r.title).slice(0, 80);
    if (sig(now as any) === sig(f.tracks) && title === r.title) return;
    await writeItems(r.job_id, f.tracks);
    await q("update cards set title=$2, icons=$3, updated_at=$4 where id=$1", [r.id, title, JSON.stringify(f.tracks.map((t) => t.icon)), Date.now()]);
    updated++;
  });
  return { checked: rows.length, updated, missing };
}

/** Is this card one that came in from Yoto (and not built on the site)? */
export async function isImported(cardId: string) {
  return !!(await one("select 1 from cards c join jobs j on j.id=c.job_id where c.id=$1 and j.imported", [cardId]));
}
