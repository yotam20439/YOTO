import { readStored } from "./shelf-store";
import { safeFetch } from "./netguard";
import { notify, alertTrouble } from "./push";
import { autoThemes } from "./variety";
import { track } from "./track";
import { q, one, newId } from "./db";
import { resolveSource, estSeconds, isYouTube } from "./sources";
import * as yoto from "./yoto";
import { chooseIcons } from "./art";
import { publicIcons, chooseOfficial } from "./yoto-icons";
import { publishCard } from "./publish";

const TICK_BUDGET_MS = 45_000;
const CONCURRENT_UPLOADS = 3;
const TRANSCODE_TIMEOUT_MS = 20 * 60_000;

export type ItemRow = {
  id: string; job_id: string; source_id: string | null; pos: number; card_idx: number; title: string; url: string;
  kind: string; duration: number; bytes: number; included: boolean; status: string; upload_id: string | null;
  sha: string | null; info: any; icon: string | null; error: string; attempts: number; updated_at: number;
};

export async function createJob(userId: string, urls: string[], title = "") {
  const id = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'resolving')", [id, userId, title]);
  for (const url of urls) {
    const kind = isYouTube(url) ? "youtube" : "online";
    await q("insert into sources(id,job_id,url,kind,status) values($1,$2,$3,$4,$5)", [
      newId("s_"), id, url, kind, kind === "youtube" ? "needs_helper" : "pending",
    ]);
  }
  return id;
}

async function nextPos(jobId: string) {
  const r = await one("select coalesce(max(pos),0)+1 as p from items where job_id=$1", [jobId]);
  return Number(r?.p || 1);
}

export async function addItems(jobId: string, sourceId: string, kind: string, found: { title: string; url: string; duration: number; bytes: number }[]) {
  const keyOf = (u: string) => (/youtube\.com\/watch/.test(u) ? u : u.split("?")[0]);
  const existing = new Set((await q("select url from items where job_id=$1", [jobId])).map((r) => keyOf(r.url)));
  let pos = await nextPos(jobId);
  let added = 0;
  for (const f of found) {
    const key = keyOf(f.url);
    if (existing.has(key)) continue;
    existing.add(key);
    const tooLong = f.duration > yoto.LIMITS.trackSeconds - 30;
    // a podcast's teasers for its paid episodes start unticked in the review (they can be ticked back)
    const teaser = /^\s*premium preview\b/i.test(f.title || "");
    await q(
      `insert into items(id,job_id,source_id,pos,title,url,kind,duration,bytes,included,status,error)
       values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [newId("i_"), jobId, sourceId, pos++, f.title || "רצועה", f.url, kind, f.duration || 0, f.bytes || 0, !tooLong && !teaser, tooLong ? "skipped" : "pending", tooLong ? "ארוך משעה – יותר מדי לרצועה אחת ב-Yoto" : ""],
    );
    added++;
  }
  return added;
}

/** Splits included items into cards within Yoto's limits. Big sources default to the newest that fit one card. */
export async function planCards(jobId: string) {
  const items = (await q("select * from items where job_id=$1 and status<>'skipped' order by pos", [jobId])) as ItemRow[];
  const bySource = new Map<string, ItemRow[]>();
  for (const it of items) { const k = it.source_id || ""; if (!bySource.has(k)) bySource.set(k, []); bySource.get(k)!.push(it); }
  for (const list of bySource.values()) {
    const total = list.reduce((s, x) => s + estSeconds(x), 0);
    if (list.length > 100 || total > 3 * yoto.LIMITS.seconds) {
      let acc = 0, n = 0;
      for (const x of list) { acc += estSeconds(x); if (acc > yoto.LIMITS.seconds - 300 || n >= 100) break; n++; }
      for (let i = n; i < list.length; i++) await q("update items set included=false where id=$1", [list[i].id]);
    }
  }
  await repack(jobId);
}

export async function repack(jobId: string) {
  const items = (await q("select * from items where job_id=$1 and included and status<>'skipped' order by pos", [jobId])) as ItemRow[];
  let card = 0, secs = 0, bytes = 0, count = 0;
  for (const it of items) {
    const s = estSeconds(it), b = it.bytes || s * 16000;
    if (count && (count >= yoto.LIMITS.tracks || secs + s > yoto.LIMITS.seconds - 120 || bytes + b > yoto.LIMITS.bytes - 10e6)) { card++; secs = 0; bytes = 0; count = 0; }
    secs += s; bytes += b; count++;
    await q("update items set card_idx=$2 where id=$1", [it.id, card]);
  }
}

async function resolvePending(jobId: string, deadline: number) {
  const pending = await q("select * from sources where job_id=$1 and status='pending' order by created_at", [jobId]);
  for (const s of pending) {
    if (Date.now() > deadline) return;
    await q("update sources set status='resolving' where id=$1", [s.id]);
    try {
      const r = await resolveSource(s.url);
      if (r.kind === "online") {
        const n = await addItems(jobId, s.id, "online", r.items);
        await q("update sources set status=$2,label=$3,error=$4,image=$5 where id=$1", [s.id, n ? "ready" : "error", r.label, n ? "" : r.note || "לא נמצאו קבצי שמע", r.image || null]);
      }
    } catch (e: any) {
      const blocked = e?.name === "BlockedError";
      await q("update sources set status='error',error=$2 where id=$1", [s.id, blocked ? e.message : `לא הצלחתי לקרוא את הקישור: ${e.message || e}`]);
    }
  }
}

async function maybeReview(jobId: string) {
  const open = await one("select count(*)::int as n from sources where job_id=$1 and status in ('pending','resolving','needs_helper','listing')", [jobId]);
  if (Number(open?.n) > 0) return;
  const job = await one("select status from jobs where id=$1", [jobId]);
  if (job?.status !== "resolving") return;
  const items = await one("select count(*)::int as n from items where job_id=$1 and status<>'skipped'", [jobId]);
  if (!Number(items?.n)) {
    await q("update jobs set status='empty' where id=$1", [jobId]);
    const err = (await one("select error from sources where job_id=$1 and status='error' and error<>'' limit 1", [jobId]))?.error;
    await alertTrouble(jobId, `לא נמצאו קבצים${err ? ` (${err})` : ""}`);
    return;
  }
  await planCards(jobId);
  await q("update jobs set status='review', updated_at=now() where id=$1", [jobId]);
  await autoApprove(jobId).catch((e) => console.error("auto approve", e));
}

/**
 * A short, obvious job (one card, up to 3 tracks, nothing from YouTube, not from the library) needs no review:
 * it goes straight to Yoto with the planned name and automatic icons and background. The card can be edited later.
 */
async function autoApprove(jobId: string) {
  const job = await one("select * from jobs where id=$1 and status='review'", [jobId]);
  if (!job || job.lib) return;
  const items = (await q("select * from items where job_id=$1 and included and status<>'skipped' order by pos", [jobId])) as ItemRow[];
  if (!items.length || items.length > 3 || items.some((x) => x.kind !== "online" || (x.card_idx || 0) !== 0)) return;
  if (await one("select 1 from items where job_id=$1 and not included and status<>'skipped' limit 1", [jobId])) return;
  // the same tracks are already in the library: stop at the review page, which offers that card instead
  const { findSimilar } = await import("./dedupe");
  if ((await findSimilar({ userId: job.user_id, titles: items.map((x) => x.title), trackUrls: items.map((x) => x.url) }).catch(() => [])).length) return;
  const src = await one("select label from sources where job_id=$1 and status='ready' and coalesce(label,'')<>'' order by created_at limit 1", [jobId]);
  const label = String(src?.label || "").replace(/^פודקאסט:\s*/, "");
  const title = (items.length === 1 ? items[0].title : label || items[0].title || job.title || "כרטיס חדש").slice(0, 80);
  await approve(jobId, job.user_id, [{ title, items: items.map((x) => ({ id: x.id, title: x.title })) }]);
  await q("update jobs set auto=true where id=$1", [jobId]);
  await track("job_auto", { userId: job.user_id, meta: { tracks: items.length } });
}

export function cleanTheme(t: any): string | null { return typeof t === "string" && /^[a-z]{2,20}$/.test(t) ? t : null; }
/** A user photo for the cover: base64 JPEG/PNG, already shrunk in the browser (max ~700KB). */
export function cleanPhoto(p: any): string | null {
  if (typeof p !== "string") return null;
  const b64 = p.replace(/^data:image\/(jpeg|png);base64,/, "");
  return /^[A-Za-z0-9+/=]+$/.test(b64) && b64.length < 950_000 ? b64 : null;
}

export async function approve(jobId: string, userId: string, cards: { title: string; theme?: string; photo?: string | null; items: { id: string; title: string; icon?: string }[] }[], share = false) {
  const job = await one("select * from jobs where id=$1 and user_id=$2", [jobId, userId]);
  if (!job) throw new Error("not found");
  if (job.status !== "review") throw new Error("already approved");
  const seen = new Set<string>();
  for (const c of cards) {
    if (c.items.length > 100) throw new Error("בכרטיס אחד יכולות להיות עד 100 רצועות");
    for (const it of c.items) { if (seen.has(it.id)) throw new Error("רצועה מופיעה בשני כרטיסים"); seen.add(it.id); }
  }
  await q("update items set included=false where job_id=$1", [jobId]);
  // cards left on "automatic" get a background of their own, different from each other and from the user's other cards
  let autoIdx = cards.map((c, i) => (!cleanTheme(c.theme) && !cleanPhoto(c.photo) && c.items.length ? i : -1)).filter((i) => i >= 0);
  // a card made of one podcast that has its own picture gets the podcast-picture cover
  const { artSourceFor } = await import("./podcast-art");
  for (const ci of autoIdx) if (await artSourceFor(jobId, cards[ci].items.map((x) => x.id))) cards[ci] = { ...cards[ci], theme: "podcast" };
  autoIdx = autoIdx.filter((ci) => cards[ci].theme !== "podcast");
  const autos = await autoThemes(userId, autoIdx.map((i) => cards[i].title));
  autoIdx.forEach((ci, k) => { cards[ci] = { ...cards[ci], theme: autos[k] }; });
  let pos = 1;
  for (const [ci, c] of cards.entries()) {
    if (!c.items.length) continue;
    await q("insert into cards(id,job_id,user_id,idx,title,theme,photo) values($1,$2,$3,$4,$5,$6,$7)", [newId("c_"), jobId, userId, ci, c.title.trim().slice(0, 80) || `כרטיס ${ci + 1}`, cleanTheme(c.theme), cleanPhoto(c.photo)]);
    for (const it of c.items) {
      const icon = typeof it.icon === "string" && /^([yp]:[\w-]{4,80}|[a-z0-9]{2,20})$/.test(it.icon) ? it.icon : null;
      await q("update items set included=true, card_idx=$3, pos=$4, title=$5, icon=$6 where id=$1 and job_id=$2", [it.id, jobId, ci, pos++, (it.title || "").trim().slice(0, 120) || "רצועה", icon]);
    }
  }
  await q("update items set status='waiting_helper' where job_id=$1 and included and kind='youtube' and status='pending'", [jobId]);
  for (const r of await q("select url from items where job_id=$1 and not included and url like 'blob:%'", [jobId])) dropUpload(r.url);
  if (job.lib) await (await import("./library")).applyPreset(jobId, job.lib);
  await q("update jobs set status='processing', title=$2, share=$3, updated_at=now() where id=$1", [jobId, cards[0]?.title || job.title, !!share && !job.lib]);
}

/** Removes an uploaded file from private storage (once Yoto has its own copy, or if it was left out). */
export function dropUpload(ref: string) {
  import("./files").then(({ dropAny }) => dropAny(ref.slice(5))).catch((e) => console.error("drop upload", e));
}

/** Adds files uploaded from the user's device as a ready source. */
export async function addUploads(jobId: string, files: { pathname: string; name: string; size: number }[]) {
  // files named as content we may not use are left out (and deleted from storage)
  const { isBlockedTrack } = await import("./blocked");
  for (const f of files.filter((f) => isBlockedTrack(f.name))) dropUpload(`blob:${f.pathname}`);
  files = files.filter((f) => !isBlockedTrack(f.name));
  if (!files.length) return 0;
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, "upload:", "קבצים מהמכשיר"]);
  await addItems(jobId, sid, "online", files.map((f) => ({ title: f.name.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/[_]+/g, " ").trim() || "רצועה", url: `blob:${f.pathname}`, duration: 0, bytes: f.size || 0 })));
  return files.length;
}

const ownerCache = new Map<string, { at: number; list: { url: string }[] }>();
async function ownerTracks(owner: string, cardId: string) {
  const k = owner + ":" + cardId, hit = ownerCache.get(k);
  if (hit && Date.now() - hit.at < 4 * 60_000) return hit.list;
  const list = await yoto.playableTracks(owner, cardId);
  ownerCache.set(k, { at: Date.now(), list });
  return list;
}

async function startUpload(userId: string, it: ItemRow) {
  await q("update items set status='uploading', attempts=attempts+1, updated_at=$2 where id=$1", [it.id, Date.now()]);
  try {
    let buf: Buffer;
    if (it.url.startsWith("yotocopy:")) {
      // a card added from the library: take the audio from the creator's own Yoto card (fresh signed URL)
      const [, owner, cardId, idx] = it.url.split(":");
      const list = await ownerTracks(owner, cardId);
      const src = list[Number(idx)];
      if (!src?.url) throw new Error("הרצועה כבר לא נמצאת בכרטיס המקורי");
      const r = await fetch(src.url, { signal: AbortSignal.timeout(120_000) });
      if (!r.ok) throw new Error(`הקובץ מהכרטיס המקורי החזיר ${r.status}`);
      buf = Buffer.from(await r.arrayBuffer());
    } else if (it.url.startsWith("libblob:")) {
      // a library card: our own saved copy of the audio
      buf = await readStored(it.url.slice(8));
    } else if (it.url.startsWith("blob:inv/")) {
      // a recording a grandparent sent through a recording link
      buf = await (await import("./invites")).readRecording(it.url.slice(5));
    } else if (it.url.startsWith("blob:")) {
      // a file the user uploaded from their device (private storage)
      buf = await (await import("./files")).readAny(it.url.slice(5), "הקובץ שהועלה לא נמצא");
    } else {
      const src = await safeFetch(it.url, { headers: { "User-Agent": "Mozilla/5.0 Myostudio" }, signal: AbortSignal.timeout(120_000) });
      if (!src.ok) throw new Error(`המקור החזיר ${src.status}`);
      const len = Number(src.headers.get("content-length") || 0);
      if (len > yoto.LIMITS.trackBytes) throw new Error("הקובץ גדול מ-100MB, יותר מדי לרצועה אחת");
      buf = Buffer.from(await src.arrayBuffer());
    }
    if (buf.length > yoto.LIMITS.trackBytes) throw new Error("הקובץ גדול מ-100MB, יותר מדי לרצועה אחת");
    const head = buf.subarray(0, 12);
    const isAudio = head.toString("latin1", 0, 3) === "ID3" || (head[0] === 0xff && (head[1] & 0xe0) === 0xe0) || head.toString("latin1", 4, 8) === "ftyp" || head.toString("latin1", 0, 4) === "OggS" || head.toString("latin1", 0, 4) === "RIFF" || head.toString("latin1", 0, 4) === "fLaC";
    if (!isAudio) throw new Error("מה שהורד הוא לא קובץ שמע (אולי דף שגיאה)");
    const { uploadUrl, uploadId } = await yoto.getUploadUrl(userId);
    const magic = head.toString("latin1", 0, 4);
    const ct = head.toString("latin1", 4, 8) === "ftyp" ? "audio/mp4" : magic === "RIFF" ? "audio/wav" : magic === "OggS" ? "audio/ogg" : magic === "fLaC" ? "audio/flac" : "audio/mpeg";
    await yoto.putAudio(uploadUrl, buf, ct);
    await q("update items set status='transcoding', upload_id=$2, bytes=$3, updated_at=$4 where id=$1", [it.id, uploadId, buf.length, Date.now()]);
  } catch (e: any) {
    if (e instanceof yoto.YotoAuthError) throw e;
    const msg = String(e?.message || e);
    if (it.attempts + 1 < 3 && !/100MB|לא קובץ שמע/.test(msg)) await q("update items set status='pending', error=$2 where id=$1", [it.id, msg]);
    else await q("update items set status='error', error=$2 where id=$1", [it.id, msg]);
  }
}

async function pollTranscodes(userId: string, jobId: string) {
  const rows = (await q("select * from items where job_id=$1 and status='transcoding'", [jobId])) as ItemRow[];
  for (const it of rows) {
    try {
      const t = await yoto.checkTranscode(userId, it.upload_id!);
      if (t) {
        if (it.url.startsWith("blob:")) dropUpload(it.url);
        await q("update items set status='ready', sha=$2, info=$3, duration=$4, updated_at=$5 where id=$1", [it.id, t.transcodedSha256, JSON.stringify(t.transcodedInfo || {}), Math.round(t.transcodedInfo?.duration || it.duration || 0), Date.now()]);
      } else if (Date.now() - Number(it.updated_at) > TRANSCODE_TIMEOUT_MS) {
        await q("update items set status='error', error='ההמרה ב-Yoto לקחה יותר מדי זמן' where id=$1", [it.id]);
      }
    } catch (e: any) {
      if (e instanceof yoto.YotoAuthError) throw e;
    }
  }
}

async function buildCards(userId: string, jobId: string) {
  const cards = await q("select * from cards where job_id=$1 and status in ('planned','building') order by idx", [jobId]);
  for (const c of cards) {
    const items = (await q("select * from items where job_id=$1 and included and card_idx=$2 order by pos", [jobId, c.idx])) as ItemRow[];
    if (items.some((x) => !["ready", "error"].includes(x.status))) continue;
    const ready = items.filter((x) => x.status === "ready");
    if (!ready.length) { await q("update cards set status='error', error='אף רצועה לא עלתה' where id=$1", [c.id]); await alertTrouble(jobId, "אף רצועה לא עלתה"); continue; }
    await q("update cards set status='building' where id=$1", [c.id]);
    await publishCard(userId, c, ready);
    await track("card_done", { userId, meta: { title: c.title, tracks: ready.length, card: c.id, follow: c.follow ? true : undefined } });
    const bad = items.filter((x) => x.status === "error");
    if (bad.length) await alertTrouble(jobId, `${bad.length} רצועות נכשלו: ${bad[0].error || ""}`);
    await notify(userId, c.follow
      ? { title: "🎧 פרק חדש בכרטיס!", body: `"${c.title}" התעדכן ב-Yoto עם פרקים חדשים.`, url: `/cards/${c.id}`, tag: `card-${c.id}` }
      : { title: "הכרטיס מוכן! 🎉", body: `"${c.title}" מחכה לכם באפליקציית Yoto.${bad.length ? ` (${bad.length} רצועות לא עלו)` : ""}`, url: `/jobs/${jobId}`, tag: `card-${c.id}` });
    const j = await one("select share from jobs where id=$1", [jobId]);
    if (j?.share) {
      // the user ticked "share with the community": the finished card goes straight to the library
      try { const lib = await import("./library"); const id = await lib.publishCard(userId, c.id); await track("library_share", { userId, meta: { entry: id, auto: true } }); }
      catch (e: any) { console.warn("auto share skipped:", e?.message || e); }
    }
  }
}

async function finishIfDone(jobId: string) {
  const open = await one("select count(*)::int as n from cards where job_id=$1 and status not in ('done','error')", [jobId]);
  if (Number(open?.n) === 0) await q("update jobs set status='done', updated_at=now() where id=$1 and status='processing'", [jobId]);
}

/** One slice of work. Returns true if more work can be done right away (the caller schedules another tick). */
export async function tick(jobId: string): Promise<boolean> {
  const { measure } = await import("./cpu");
  return measure("jobs", () => tickJob(jobId));
}
async function tickJob(jobId: string): Promise<boolean> {
  const start = Date.now();
  const lock = await one("update jobs set last_tick=$2, ticked_at=$2 where id=$1 and last_tick < $3 returning *", [jobId, start, start - 55_000]);
  if (!lock) return false;
  const job = lock;
  try {
    if (job.status === "resolving") {
      await resolvePending(jobId, start + TICK_BUDGET_MS);
      await maybeReview(jobId);
      const left = await one("select count(*)::int as n from sources where job_id=$1 and status='pending'", [jobId]);
      if (Number(left?.n) > 0) return true;
      // approved on its own (a short job): go on uploading
      return (await one("select status from jobs where id=$1", [jobId]))?.status === "processing";
    }
    if (job.status !== "processing") return false;
    while (Date.now() - start < TICK_BUDGET_MS) {
      const busy = await one("select count(*)::int as n from items where job_id=$1 and status='uploading'", [jobId]);
      const free = Math.max(0, CONCURRENT_UPLOADS - Number(busy?.n || 0));
      const todo = free ? ((await q("select * from items where job_id=$1 and included and kind='online' and status='pending' order by pos limit $2", [jobId, free])) as ItemRow[]) : [];
      await Promise.all(todo.map((it) => startUpload(job.user_id, it)));
      await pollTranscodes(job.user_id, jobId);
      await buildCards(job.user_id, jobId);
      await finishIfDone(jobId);
      const st = await one("select status from jobs where id=$1", [jobId]);
      if (st?.status !== "processing") return false;
      const active = await one("select count(*)::int as n from items where job_id=$1 and included and (status in ('uploading','transcoding') or (kind='online' and status='pending'))", [jobId]);
      if (!Number(active?.n)) return false; // only waiting for the local helper
      await new Promise((r) => setTimeout(r, 3000));
    }
    return true;
  } catch (e: any) {
    if (e instanceof yoto.YotoAuthError) {
      await q("update jobs set status='needs_yoto', updated_at=now() where id=$1", [jobId]);
      return false;
    }
    console.error("tick error", e);
    return true;
  } finally {
    await q("update jobs set last_tick=0 where id=$1", [jobId]);
  }
}

/** Unsticks items left mid-upload by a function that was cut off, then resumes processing. */
export async function recover(jobId: string) {
  await q("update items set status='pending' where job_id=$1 and status='uploading' and updated_at < $2", [jobId, Date.now() - 4 * 60_000]);
  await q("update jobs set status='processing' where id=$1 and status='needs_yoto'", [jobId]);
}

export async function jobView(jobId: string, userId: string) {
  const job = await one("select id,title,status,created_at,lib,auto from jobs where id=$1 and user_id=$2", [jobId, userId]);
  if (!job) return null;
  const sources = await q("select id,url,kind,status,label,error,(image is not null) as has_art from sources where job_id=$1 order by created_at", [jobId]);
  const items = await q("select id,source_id,pos,card_idx,title,kind,duration,bytes,included,status,error,icon from items where job_id=$1 order by pos", [jobId]);
  const cards = await q("select id,idx,title,status,yoto_card_id,error,icons from cards where job_id=$1 order by idx", [jobId]);
  return { job, sources, items, cards };
}
