import { q, one, newId } from "./db";
import { safeFetch } from "./netguard";
const newIdOf = newId;
import * as yoto from "./yoto";
import { familyIds, yotoUserOf } from "./family";
import { grab, storeIcon } from "./library";

/**
 * Cards the user already made in Yoto (Make Your Own), brought into "my cards" so they can be edited here.
 * Nothing is downloaded or uploaded again: each track keeps pointing at the audio Yoto already holds (yoto:#sha),
 * and saving an edit rewrites the same card in Yoto. The cover is kept exactly as it was.
 */

export type YotoCardInfo = { cardId: string; title: string; cover: string | null; tracks: number; ok: boolean; reason?: string; imported: boolean; big?: boolean };
/** A card over the track limit comes in as new cards: split into parts of up to 100, or only a chosen range. The original stays in Yoto as it is. */
export type BigChoice = { mode: "split" } | { mode: "range"; from: number; to: number };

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
  const rows = await q("select yoto_card_id, yoto_source from cards where (yoto_card_id is not null or yoto_source is not null) and (user_id = any($1::text[]) or yoto_user=$2)", [ids, owner]);
  // a big card that was split (or filtered) into new cards counts as brought in
  return new Set(rows.flatMap((r) => [r.yoto_card_id, r.yoto_source]).filter(Boolean) as string[]);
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
      const big = !f.reason && f.tracks.length > MAX_TRACKS;
      return { cardId: m.cardId, title: c.title || m.title || "כרטיס בלי שם", cover: c.metadata?.cover?.imageL || m.cover || null, tracks: f.tracks.length, ok: !f.reason && !big, big, reason: f.reason || (big ? `יש בו ${f.tracks.length} רצועות, ובכרטיס אפשר עד ${MAX_TRACKS}` : undefined), imported: false };
    } catch (e: any) {
      if (e instanceof yoto.YotoAuthError) throw e;
      return { cardId: m.cardId, title: m.title, cover: m.cover || null, tracks: 0, ok: false, reason: "לא הצלחנו לקרוא את הכרטיס מ-Yoto", imported: false };
    }
  });
}

/** How many cards are waiting to be brought in (for the offer right after connecting Yoto). */
export async function countImportable(userId: string): Promise<number> {
  return (await listYotoCards(userId)).filter((c) => c.ok || c.big).length;
}

async function grabCover(url: string | null | undefined): Promise<string | null> {
  if (!url || !/^https?:\/\//.test(url)) return null;
  try {
    const r = await safeFetch(url, { signal: AbortSignal.timeout(12000) });
    if (!r.ok) return null;
    const b = Buffer.from(await r.arrayBuffer());
    return b.length > 0 && b.length < 700_000 ? b.toString("base64") : null;
  } catch { return null; }
}

async function writeItems(jobId: string, tracks: Track[]) {
  await q("delete from items where job_id=$1", [jobId]);
  const out: { id: string; title: string; sha: string; info: any; icon: string | null }[] = [];
  for (const [i, t] of tracks.entries()) {
    const id = newId("i_");
    await q(`insert into items(id,job_id,pos,card_idx,title,url,kind,duration,included,status,sha,info,icon)
             values($1,$2,$3,0,$4,$5,'yoto',$6,true,'ready',$7,$8,$9)`,
      [id, jobId, i + 1, t.title, `yoto:#${t.sha}`, t.duration, t.sha, JSON.stringify(t.info), t.icon]);
    out.push({ id, title: t.title, sha: t.sha, info: t.info, icon: t.icon });
  }
  return out;
}

/** The parts a big card comes in as. */
function partsOf(tracks: Track[], choice: BigChoice): Track[][] {
  if (choice.mode === "range") {
    const from = Math.max(1, Math.floor(choice.from || 1));
    const to = Math.min(tracks.length, Math.floor(choice.to || from + MAX_TRACKS - 1), from + MAX_TRACKS - 1);
    return to >= from ? [tracks.slice(from - 1, to)] : [];
  }
  const out: Track[][] = [];
  for (let i = 0; i < tracks.length; i += MAX_TRACKS) out.push(tracks.slice(i, i + MAX_TRACKS));
  return out;
}

/** Brings the chosen Yoto cards in as site cards. Returns the new card ids, and what could not come in. */
export async function importYotoCards(userId: string, yotoIds: string[], bigChoices: Record<string, BigChoice> = {}) {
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
    if (f.tracks.length > MAX_TRACKS) {
      const choice = bigChoices[yid];
      if (!choice) { failed.push({ title, reason: `יש בו ${f.tracks.length} רצועות: בוחרים לפצל אותו או לייבא רק חלק` }); return; }
      const parts = partsOf(f.tracks, choice);
      if (!parts.length) { failed.push({ title, reason: "טווח הרצועות שנבחר ריק" }); return; }
      const { publishCard } = await import("./publish");
      for (const [i, part] of parts.entries()) {
        const t = parts.length > 1 ? `${title.slice(0, 70)} (${i + 1})` : choice.mode === "range" ? `${title.slice(0, 66)} (${(choice as any).from}-${(choice as any).from + part.length - 1})` : title;
        const jobId = newId("j_"), cardId = newId("c_");
        await q("insert into jobs(id,user_id,title,status,imported) values($1,$2,$3,'done',true)", [jobId, userId, t]);
        const items = await writeItems(jobId, part);
        await q(`insert into cards(id,job_id,user_id,idx,title,status,photo,exact_cover,cover_png,yoto_source,yoto_user)
                 values($1,$2,$3,0,$4,'processing',$5,$6,$5,$7,$8)`, [cardId, jobId, userId, t, cover, !!cover, yid, owner]);
        try {
          // a new card in Yoto with the same audio (nothing is uploaded again); the original card isn't touched
          await publishCard(userId, { id: cardId, title: t, theme: null, photo: cover, exact_cover: !!cover, yoto_card_id: null }, items);
          done.push({ id: cardId, title: t, yotoId: yid });
        } catch (e: any) {
          await q("delete from jobs where id=$1", [jobId]);
          if (e instanceof yoto.YotoAuthError) throw e;
          console.error("split import", e);
          failed.push({ title: t, reason: "יצירת הכרטיס ב-Yoto נכשלה" });
        }
      }
      return;
    }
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

/* ---------- cards someone shared with the user (Yoto's "Shared cards") ---------- */

export type SharedCardInfo = { cardId: string; title: string; cover: string | null; tracks: number; ok: boolean; reason?: string; imported: boolean };

/**
 * Cards in the user's Yoto library that another person made and shared with them by link ("shared-digitally").
 * Yoto's own cards (bought or free) are never listed, and neither are the user's own (those are the regular sync).
 */
export async function listSharedCards(userId: string): Promise<SharedCardInfo[]> {
  const lib = await yoto.familyLibrary(userId);
  const mine = new Set((await yoto.listMine(userId)).map((c) => c.cardId));
  const items: any[] = (lib?.cards || []).filter((x: any) => x?.shareType === "shared-digitally" && x?.card?.userId && x.card.userId !== "yoto"
    && !mine.has(x.cardId) && x.inFamilyLibrary !== false && !x.card.deleted);
  const done = new Set((await q("select shared_from from cards where user_id=$1 and shared_from is not null", [userId])).map((r: any) => r.shared_from));
  const { isBlockedName } = await import("./blocked");
  return pool(items, 4, async (x) => {
    const cardId = String(x.cardId), title = String(x.card?.title || "כרטיס בלי שם").slice(0, 80);
    const cover = x.metadata?.cover?.imageL || x.card?.metadata?.cover?.imageL || null;
    if (done.has(cardId)) return { cardId, title, cover, tracks: 0, ok: false, imported: true };
    if (isBlockedName(title)) return { cardId, title, cover, tracks: 0, ok: false, imported: false, reason: "לא ניתן לעשות שימוש בתוכן הזה מפאת זכויות יוצרים" };
    try {
      const n = (await yoto.playableTracks(userId, cardId)).filter((t) => /^https?:\/\//.test(t.url)).length;
      return { cardId, title, cover, tracks: n, ok: n > 0, imported: false, reason: n ? undefined : "אין בכרטיס רצועות שאפשר להעתיק (למשל רדיו או סטרימינג)" };
    } catch (e: any) {
      if (e instanceof yoto.YotoAuthError) throw e;
      console.error("shared card read", cardId, String(e?.message || e).slice(0, 300));
      return { cardId, title, cover, tracks: 0, ok: false, imported: false, reason: "לא הצלחנו לקרוא את הכרטיס מ-Yoto" };
    }
  });
}

/**
 * Copies cards shared with the user into their own account: a new card of theirs (editable here like any other),
 * with the audio taken from the shared card; the shared card itself isn't touched. Returns the new jobs (they upload in the background).
 */
export async function copySharedCards(userId: string, sharedIds: string[]) {
  const allowed = new Map((await listSharedCards(userId)).filter((c) => c.ok).map((c) => [c.cardId, c]));
  const { isBlockedTrack } = await import("./blocked");
  const done: { id: string; title: string; jobId: string }[] = [];
  const failed: { title: string; reason: string }[] = [];
  for (const sid of [...new Set(sharedIds)].slice(0, 12)) {
    const info = allowed.get(sid);
    if (!info) { failed.push({ title: sid, reason: "הכרטיס לא נמצא בין הכרטיסים ששותפו איתכם" }); continue; }
    const tracks = (await yoto.playableTracks(userId, sid)).map((t, i) => ({ ...t, i }))
      .filter((t) => /^https?:\/\//.test(t.url) && !isBlockedTrack(t.title)).slice(0, MAX_TRACKS);
    if (!tracks.length) { failed.push({ title: info.title, reason: "אין בכרטיס רצועות שאפשר להעתיק" }); continue; }
    const cover = await grabCover(info.cover);
    const jobId = newId("j_"), cardId = newId("c_"), srcId = newId("s_");
    await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, info.title]);
    await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [srcId, jobId, `yotoshared:${sid}`, `שותף איתי ב-Yoto: ${info.title}`]);
    for (const [k, t] of tracks.entries()) {
      // the audio is fetched from the shared card at upload time (a fresh signed link each time)
      await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status)
               values($1,$2,$3,$4,0,$5,$6,'online',$7,true,'pending')`,
        [newId("i_"), jobId, srcId, k + 1, (t.title || `רצועה ${k + 1}`).slice(0, 120), `yotocopy:${userId}:${sid}:${t.i}`, Math.round(t.duration || 0)]);
    }
    await q("insert into cards(id,job_id,user_id,idx,title,photo,exact_cover,shared_from) values($1,$2,$3,0,$4,$5,$6,$7)",
      [cardId, jobId, userId, info.title, cover, !!cover, sid]);
    done.push({ id: cardId, title: info.title, jobId });
  }
  return { done, failed };
}

/**
 * Brings back a card that was deleted from the user's Yoto account: a new card in the same account with the same audio
 * (Yoto keeps it), the same cover and icons; it comes back to the user's cards here, kept out of the library.
 * Queued by the admin in settings('restore_deleted_cards') as [{userId, title}]; run by the background watch.
 */
export async function runRestoreQueue() {
  const row = await one("delete from settings where k='restore_deleted_cards' returning v").catch(() => null);
  if (!row?.v) return;
  const log: string[] = [];
  for (const r of (JSON.parse(row.v) as { userId: string; title: string }[]).slice(0, 10)) {
    try {
      const all = await yoto.listMineWithDeleted(r.userId);
      const hit = all.filter((c: any) => String(c.title || "").trim() === r.title.trim() && (c.deleted || c.deletedAt))
        .sort((a: any, b: any) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")))[0];
      if (!hit) { log.push(`${r.userId} ${r.title}: no deleted card with that title (${all.length} cards seen)`); continue; }
      const c = await yoto.getContent(r.userId, hit.cardId);
      const f = flatten(c);
      if (f.reason || !f.tracks.length) { log.push(`${r.userId} ${r.title}: ${f.reason || "no tracks"} (card ${hit.cardId})`); continue; }
      const coverUrl = c.metadata?.cover?.imageL || hit.metadata?.cover?.imageL || undefined;
      const built = f.tracks.slice(0, MAX_TRACKS).map((t) => ({ title: t.title, sha: t.sha, info: t.info, icon: t.icon?.startsWith("y:") ? `yoto:#${t.icon.slice(2)}` : undefined }));
      const newId = await yoto.saveCard(r.userId, { title: r.title, tracks: built, coverUrl });
      const cover = await grabCover(coverUrl);
      const jobId = newIdOf("j_"), cardId = newIdOf("c_");
      await q("insert into jobs(id,user_id,title,status,imported) values($1,$2,$3,'done',true)", [jobId, r.userId, r.title]);
      await writeItems(jobId, f.tracks.slice(0, MAX_TRACKS));
      await q(`insert into cards(id,job_id,user_id,idx,title,status,yoto_card_id,photo,exact_cover,cover_png,icons,updated_at,yoto_user,no_library)
               values($1,$2,$3,0,$4,'done',$5,$6,$7,$6,$8,$9,$10,true)`,
        [cardId, jobId, r.userId, r.title, newId, cover, !!cover, JSON.stringify(f.tracks.map((t) => t.icon)), Date.now(), await yotoUserOf(r.userId)]);
      log.push(`${r.userId} ${r.title}: restored as Yoto card ${newId} (${built.length} tracks), site card ${cardId}`);
    } catch (e: any) { log.push(`${r.userId} ${r.title}: ${String(e?.message || e).slice(0, 300)}`); }
  }
  await q("insert into settings(k,v,updated_at) values('restore_deleted_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [log.join("\n"), Date.now()]);
}

/**
 * One-off, at the admin's request (settings 'redo_pijama' = JSON list of user ids): rebuild a user's own Pijama card
 * from scratch. Takes the Pijama card in their Yoto account (live or deleted) with the most tracks, creates a fresh card
 * from it first, and only then deletes the other live Pijama cards (from Yoto and from the site). The result, with
 * whether the new card's first tracks play, goes to settings 'redo_pijama_result'.
 */
export async function runRedoPijama() {
  const row = await one("delete from settings where k='redo_pijama' returning v").catch(() => null);
  if (!row?.v) return;
  const log: string[] = [];
  const isPij = (t: any) => /פיג|pij/i.test(String(t || ""));
  for (const userId of (JSON.parse(row.v) as string[]).slice(0, 5)) {
    try {
      const all = (await yoto.listMineWithDeleted(userId)).filter((c: any) => isPij(c.title));
      log.push(`${userId}: ${all.length} Pijama cards on Yoto: ${all.map((c: any) => `${c.cardId}${c.deleted || c.deletedAt ? " (deleted)" : ""}`).join(", ")}`);
      // the source: the one with the most playable tracks
      let best: { id: string; title: string; c: any; f: ReturnType<typeof flatten>; live: boolean } | null = null;
      for (const c of all) {
        try {
          const full = await yoto.getContent(userId, c.cardId);
          const f = flatten(full);
          if (!f.reason && f.tracks.length && (!best || f.tracks.length > best.f.tracks.length)) best = { id: c.cardId, title: String(c.title).trim(), c: full, f, live: !(c.deleted || c.deletedAt) };
        } catch (e: any) { log.push(`  ${c.cardId}: can't read (${String(e?.message || e).slice(0, 80)})`); }
      }
      if (!best) { log.push("  no card with tracks to rebuild from: nothing changed"); continue; }
      const coverUrl = best.c.metadata?.cover?.imageL || undefined;
      const built = best.f.tracks.slice(0, MAX_TRACKS).map((t) => ({ title: t.title, sha: t.sha, info: t.info, icon: t.icon?.startsWith("y:") ? `yoto:#${t.icon.slice(2)}` : undefined }));
      const newId = await yoto.saveCard(userId, { title: best.title, tracks: built, coverUrl });
      log.push(`  created ${newId} from ${best.id} (${built.length} tracks)`);
      // only now: the old live ones go, from Yoto and from the site
      for (const c of all.filter((c: any) => !(c.deleted || c.deletedAt) && c.cardId !== newId)) {
        try { await yoto.deleteCard(userId, c.cardId); log.push(`  deleted ${c.cardId} on Yoto`); }
        catch (e: any) { log.push(`  couldn't delete ${c.cardId}: ${String(e?.message || e).slice(0, 100)}`); }
      }
      const old = await q("select id, job_id from cards where user_id=$1 and title ~* 'פיג|pij'", [userId]);
      for (const o of old) {
        await q("delete from cards where id=$1", [o.id]);
        const left = await one("select count(*)::int as n from cards where job_id=$1", [o.job_id]);
        if (!Number(left?.n)) await q("delete from jobs where id=$1", [o.job_id]);
      }
      const cover = await grabCover(coverUrl);
      const jobId = newIdOf("j_"), cardId = newIdOf("c_");
      await q("insert into jobs(id,user_id,title,status,imported) values($1,$2,$3,'done',true)", [jobId, userId, best.title]);
      await writeItems(jobId, best.f.tracks.slice(0, MAX_TRACKS));
      await q(`insert into cards(id,job_id,user_id,idx,title,status,yoto_card_id,photo,exact_cover,cover_png,icons,updated_at,yoto_user,no_library)
               values($1,$2,$3,0,$4,'done',$5,$6,$7,$6,$8,$9,$10,true)`,
        [cardId, jobId, userId, best.title, newId, cover, !!cover, JSON.stringify(best.f.tracks.map((t) => t.icon)), Date.now(), await yotoUserOf(userId)]);
      log.push(`  site card ${cardId} (replaced ${old.length})`);
      // does it play?
      const r = await yoto.rawGet(userId, `/content/${encodeURIComponent(newId)}?playable=true`);
      const tr = (() => { try { return (JSON.parse(r.body).card?.content?.chapters || []).flatMap((ch: any) => ch.tracks || []); } catch { return []; } })();
      const checks: string[] = [];
      for (const t of tr.slice(0, 3)) {
        const u = String(t.trackUrl || "");
        if (!/^https?:/.test(u)) { checks.push("no link"); continue; }
        const h = await fetch(u, { headers: { Range: "bytes=0-1" } }).catch(() => null);
        checks.push(h ? `${h.status} ${h.headers.get("content-type") || ""}` : "failed");
      }
      log.push(`  playable: ${r.status}, ${tr.length} tracks, first: ${checks.join(" | ")}`);
    } catch (e: any) { log.push(`${userId}: ${String(e?.message || e).slice(0, 300)}`); }
  }
  await q("insert into settings(k,v,updated_at) values('redo_pijama_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [log.join("\n"), Date.now()]);
}

/**
 * One-off, at the admin's request (settings 'revive_card' = JSON {userId, cardId, duplicates?: [ids]}): bring a deleted
 * card back under its original id, so a physical card linked to it, and links it was shared with, work again. It saves
 * the card again with its own id and content and deleted:false, then checks Yoto's list. Only if it is live again are the
 * duplicates (made by earlier restores) deleted and the site's card pointed back at the original. Log: 'revive_card_result'.
 */
export async function runReviveCard() {
  const row = await one("delete from settings where k='revive_card' returning v").catch(() => null);
  if (!row?.v) return;
  const { userId, cardId, duplicates = [] } = JSON.parse(row.v) as { userId: string; cardId: string; duplicates?: string[] };
  const log: string[] = [];
  const state = async () => {
    const c = (await yoto.listMineWithDeleted(userId)).find((x: any) => x.cardId === cardId);
    return c ? { deleted: !!(c.deleted || c.deletedAt), deletedField: c.deleted ?? null, deletedAt: c.deletedAt ?? null } : null;
  };
  try {
    log.push(`before: ${JSON.stringify(await state())}`);
    const full = await yoto.getContent(userId, cardId);
    if (!full?.cardId) { log.push("can't read the card: nothing changed"); throw null; }
    const tracks = (full.content?.chapters || []).flatMap((c: any) => c.tracks || []).length;
    log.push(`read "${full.title}", ${tracks} tracks`);
    await yoto.postContent(userId, { cardId, title: full.title, content: full.content || {}, metadata: full.metadata || {}, deleted: false });
    const after = await state();
    log.push(`after: ${JSON.stringify(after)}`);
    if (after && !after.deleted) {
      for (const d of duplicates) {
        try { await yoto.deleteCard(userId, d); log.push(`deleted the duplicate ${d}`); }
        catch (e: any) { log.push(`couldn't delete ${d}: ${String(e?.message || e).slice(0, 100)}`); }
      }
      const n = await q("update cards set yoto_card_id=$2 where user_id=$1 and yoto_card_id = any($3) returning id", [userId, cardId, duplicates]);
      log.push(`revived. site card(s) ${n.map((x: any) => x.id).join(",") || "none"} now point at ${cardId}`);
    } else log.push("still deleted on Yoto: the duplicates stay as they are");
  } catch (e: any) { if (e) log.push(`error: ${String(e?.message || e).slice(0, 300)}`); }
  await q("insert into settings(k,v,updated_at) values('revive_card_result',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [log.join("\n"), Date.now()]);
}
