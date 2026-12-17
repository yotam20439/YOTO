import { after } from "next/server";
import { safeFetch } from "./netguard";
import { promises as fs } from "fs";
import path from "path";
import { q, one } from "./db";
import * as yoto from "./yoto";
import { internalSecret } from "./auth";
import { siteUrl } from "@/lib/site";
import { r2Ready, r2Put, r2Get, r2Del, r2Check } from "./r2";

/**
 * Library cards keep their own copy of the audio in Vercel Blob (private), so a friend's card is built from
 * our copy: no need for the source link, nor for the creator's Yoto to stay connected.
 * The free plan has 1GB for the whole store and friends' uploads pass through it too, so the shelf keeps under a budget;
 * a card that doesn't fit stays "full" and is copied from the creator's Yoto card instead.
 */
// in Vercel Blob the shelf shares the free 1GB, so it keeps to 600MB; in Cloudflare R2 (10GB free) it can take 9GB
export const BUDGET = Number(process.env.LIBRARY_STORE_MB || (r2Ready() ? 9000 : 600)) * 1024 * 1024;
const STALE_MS = 8 * 60_000;
const SLICE_MS = 240_000;

export type Stored = { path: string; bytes: number; title: string; duration: number };

/* ---- tiny storage layer: Cloudflare R2 (Vercel Blob for files from before the move), a folder for local tests ---- */
const localDir = () => process.env.LOCAL_BLOB_DIR || "";
export const storeAvailable = () => !!(r2Ready() || process.env.BLOB_READ_WRITE_TOKEN || localDir());

export async function put(name: string, buf: Buffer, contentType: string): Promise<string> {
  if (r2Ready()) {
    const key = name.replace(/(\.[a-z0-9]+)?$/i, (x) => `-${Math.random().toString(36).slice(2, 10)}${x}`);
    await r2Put(key, buf, contentType);
    // the library's copies are marked, so the move from Vercel Blob can tell them apart; other files keep a plain path
    return name.startsWith("library/") ? "r2:" + key : key;
  }
  if (localDir()) {
    const p = path.join(localDir(), name.replace(/[^\w.-]/g, "_"));
    await fs.mkdir(localDir(), { recursive: true });
    await fs.writeFile(p, buf);
    return "local:" + path.basename(p);
  }
  const { put } = await import("@vercel/blob");
  const r = await put(name, buf, { access: "private", contentType, addRandomSuffix: true, multipart: buf.length > 20 * 1024 * 1024 });
  return r.pathname;
}

export async function readStored(p: string): Promise<Buffer> {
  if (p.startsWith("local:")) return fs.readFile(path.join(localDir(), p.slice(6)));
  if (p.startsWith("r2:")) return r2Get(p.slice(3));
  return (await import("./files")).readAny(p, "העותק השמור של הרצועה לא נמצא");
}

export async function drop(paths: string[]) {
  for (const p of paths) {
    try {
      if (p.startsWith("local:")) await fs.unlink(path.join(localDir(), p.slice(6)));
      else if (p.startsWith("r2:")) await r2Del(p.slice(3));
      else await (await import("./files")).dropAny(p);
    } catch (e) { console.error("shelf drop", p, e); }
  }
}

const parse = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
export const storedOf = (r: any): Stored[] => parse(r?.stored) || [];

/** The creator's Yoto card behind a shelf entry (imported from Yoto, or shared from the site). */
export async function ownerCard(r: any): Promise<string | null> {
  if (r.yoto_card) return r.yoto_card;
  if (r.source_card) return (await one("select yoto_card_id from cards where id=$1 and status='done'", [r.source_card]))?.yoto_card_id || null;
  return null;
}

export async function usedBytes(except = "") {
  return Number((await one("select coalesce(sum(stored_bytes),0) as n from library where store_state='saved' and id<>$1", [except]))?.n || 0);
}

/** Frees an entry's copy (when it leaves the shelf). */
export async function forget(entryId: string) {
  const r = await one("select stored, original from library where id=$1", [entryId]);
  await q("update library set stored=null, stored_bytes=0, store_state='none' where id=$1", [entryId]);
  // the site's own productions keep their audio in the studio, where they can be published again
  if (!r?.original) await drop(storedOf(r).map((s) => s.path));
}

const ext = (b: Buffer) => b.toString("latin1", 4, 8) === "ftyp" ? ["m4a", "audio/mp4"] : b.toString("latin1", 0, 4) === "OggS" ? ["ogg", "audio/ogg"] : ["mp3", "audio/mpeg"];

/** Copies one entry's audio from the creator's Yoto card into our storage. */
async function saveOne(r: any): Promise<void> {
  const cardId = await ownerCard(r);
  if (!cardId || !(await yoto.isConnected(r.owner))) { await q("update library set store_state='none' where id=$1", [r.id]); return; }
  const tracks = await yoto.playableTracks(r.owner, cardId);
  if (!tracks.length) { await q("update library set store_state='none' where id=$1", [r.id]); return; }
  const names: any[] = parse(r.tracks) || parse(r.preview) || [];
  let room = BUDGET - (await usedBytes(r.id));
  const out: Stored[] = [];
  const t0 = Date.now();
  try {
    for (const [i, t] of tracks.entries()) {
      if (Date.now() - t0 > SLICE_MS) throw new Error("לקח יותר מדי זמן");
      const res = await safeFetch(t.url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) throw new Error(`הקובץ החזיר ${res.status}`);
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > room) {
        await drop(out.map((s) => s.path));
        await q("update library set store_state='full', store_at=$2 where id=$1", [r.id, Date.now()]);
        return;
      }
      const [x, ct] = ext(buf);
      const p = await put(`library/${r.id}/${String(i + 1).padStart(3, "0")}.${x}`, buf, ct);
      room -= buf.length;
      out.push({ path: p, bytes: buf.length, title: names[i]?.title || t.title || `רצועה ${i + 1}`, duration: Math.round(t.duration || 0) });
    }
  } catch (e) {
    await drop(out.map((s) => s.path));
    throw e;
  }
  const old = storedOf(r);
  await q("update library set stored=$2, stored_bytes=$3, store_state='saved', store_at=$4, store_error=null where id=$1",
    [r.id, JSON.stringify(out), out.reduce((a, s) => a + s.bytes, 0), Date.now()]);
  await drop(old.map((s) => s.path));
}

/** Keeps the shelf under the budget: the least added cards give their copy back (they're then copied from Yoto). */
export async function trim() {
  for (const r of await q("select id from library where hidden and hidden_by is distinct from 'hide' and hidden_by is distinct from 'review' and stored is not null")) await forget(r.id);
  let used = await usedBytes();
  if (used <= BUDGET) return;
  for (const r of await q("select id, stored_bytes from library where store_state='saved' and not original order by adds asc, created_at desc")) {
    if (used <= BUDGET) break;
    await forget(r.id);
    await q("update library set store_state='full' where id=$1", [r.id]);
    used -= Number(r.stored_bytes || 0);
  }
}

/** Saves the next waiting entry; returns whether more are waiting. One entry per call keeps each call short. */
/** Once R2 is connected: moves one card's copy from Vercel Blob to R2 per call, and gives "didn't fit" cards another chance. */
async function moveOneToR2(): Promise<boolean> {
  if (!r2Ready()) return false;
  await q("update library set store_state='pending' where store_state='full' and not hidden");
  const r = await one(`select id, stored from library where store_state='saved' and stored is not null
      and exists (select 1 from jsonb_array_elements(stored) s where not (s->>'path' like 'r2:%' or s->>'path' like 'local:%')) limit 1`);
  if (!r) return false;
  const old = storedOf(r);
  const moved: Stored[] = [];
  try {
    for (const s of old) {
      if (s.path.startsWith("r2:") || s.path.startsWith("local:")) { moved.push(s); continue; }
      const buf = await readStored(s.path);
      const key = `library/${r.id}/${s.path.split("/").pop()}`;
      await r2Put(key, buf, /\.m4a$/i.test(key) ? "audio/mp4" : /\.ogg$/i.test(key) ? "audio/ogg" : "audio/mpeg");
      moved.push({ ...s, path: "r2:" + key });
    }
  } catch (e) {
    console.error("move to r2", r.id, e);
    await drop(moved.filter((m) => !old.some((o) => o.path === m.path)).map((m) => m.path));
    // couldn't read the old copy: copy the card again from Yoto (straight into R2); saveOne drops the old files
    await q("update library set store_state='pending' where id=$1", [r.id]);
    return true;
  }
  await q("update library set stored=$2 where id=$1", [r.id, JSON.stringify(moved)]);
  await drop(old.filter((o) => !moved.some((m) => m.path === o.path)).map((o) => o.path));
  return true;
}
export const r2Waiting = async () => r2Ready() && !!(await one(`select 1 from library where store_state='saved' and stored is not null
  and exists (select 1 from jsonb_array_elements(stored) s where not (s->>'path' like 'r2:%' or s->>'path' like 'local:%')) limit 1`));

export async function saveNext(): Promise<boolean> {
  if (!storeAvailable()) return false;
  await trim();
  if (await moveOneToR2().catch(() => false)) return true;
  const now = Date.now();
  const r = await one(`update library set store_state='saving', store_at=$1
     where id = (select id from library where not hidden and (store_state='pending' or (store_state='saving' and store_at < $2))
                 order by adds desc, created_at limit 1)
     returning *`, [now, now - STALE_MS]);
  if (!r) return false;
  try { await saveOne(r); }
  catch (e: any) {
    console.error("shelf save", r.id, e);
    await q("update library set store_state='error', store_error=$2 where id=$1", [r.id, String(e?.message || e).slice(0, 300)]);
  }
  return !!(await one("select 1 from library where not hidden and store_state='pending' limit 1"));
}

/** Starts (or continues) saving waiting entries in the background. */
export function kickStore(origin: string) {
  if (!storeAvailable()) return;
  const base = siteUrl(origin);
  after(async () => {
    const busy = await one("select 1 from library where store_state='saving' and store_at > $1 limit 1", [Date.now() - STALE_MS]);
    const waiting = await one("select 1 from library where not hidden and store_state='pending' limit 1");
    const orphan = await one("select 1 from library where (hidden and stored is not null) or (not hidden and tracks is null and yoto_card is null and links is not null and coalesce(links_checked,0)=0) limit 1");
    if (busy || (!waiting && !orphan && !(await r2Waiting()) && (await usedBytes()) <= BUDGET)) return;
    try { await fetch(`${base}/api/library/store`, { method: "POST", headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(8000) }); } catch {}
  });
}

export const STORE_LIMIT = 1024 * 1024 * 1024; // the free plan's whole store

/** Everything in the store right now (library copies + friends' uploads in progress). */
async function storeTotal(): Promise<{ bytes: number; files: number; folders: Record<string, { bytes: number; files: number }> } | null> {
  try {
    if (localDir()) {
      const names = await fs.readdir(localDir()).catch(() => [] as string[]);
      let bytes = 0; const folders: Record<string, { bytes: number; files: number }> = {};
      for (const n of names) { const s = (await fs.stat(path.join(localDir(), n))).size; bytes += s; const f = n.split("_")[0] || "other"; folders[f] = { bytes: (folders[f]?.bytes || 0) + s, files: (folders[f]?.files || 0) + 1 }; }
      return { bytes, files: names.length, folders };
    }
    // Vercel Blob only matters until its files are copied to R2 (lib/files.ts); the copies left there are a backup
    if (!process.env.BLOB_READ_WRITE_TOKEN || (r2Ready() && (await one("select 1 from kv where k='blobs_copied'")))) return { bytes: 0, files: 0, folders: {} };
    const { list } = await import("@vercel/blob");
    let bytes = 0, files = 0, cursor: string | undefined;
    const folders: Record<string, { bytes: number; files: number }> = {};
    do {
      const r = await list({ cursor, limit: 1000 });
      for (const b of r.blobs) {
        bytes += b.size; files++;
        const f = b.pathname.includes("/") ? b.pathname.split("/")[0] : "other";
        folders[f] = { bytes: (folders[f]?.bytes || 0) + b.size, files: (folders[f]?.files || 0) + 1 };
      }
      cursor = r.hasMore ? r.cursor : undefined;
    } while (cursor);
    return { bytes, files, folders };
  } catch (e) { console.error("store total", e); return null; }
}

export async function storeStats() {
  const rows = await q("select store_state as s, count(*) as n, coalesce(sum(stored_bytes),0) as b from library where not hidden group by store_state");
  const by: Record<string, { n: number; b: number }> = {};
  for (const r of rows) by[r.s || "none"] = { n: Number(r.n), b: Number(r.b) };
  const errors = await q("select title, store_error from library where not hidden and store_state='error' order by updated_at desc limit 5");
  const total = storeAvailable() ? await storeTotal() : null;
  const r2 = r2Ready() ? { error: await r2Check(), waiting: Number((await one(`select count(*) as n from library where store_state='saved' and stored is not null and exists (select 1 from jsonb_array_elements(stored) s where not (s->>'path' like 'r2:%' or s->>'path' like 'local:%'))`))?.n || 0), moved: Number((await one(`select count(*) as n from library where store_state='saved' and stored is not null and not exists (select 1 from jsonb_array_elements(stored) s where not (s->>'path' like 'r2:%'))`))?.n || 0) } : null;
  // everything in R2 (library copies, uploads, recordings, studio audio, backups)
  const r2All = r2Ready() ? await (await import("./r2")).r2Usage().catch(() => null) : null;
  return { by, used: by.saved?.b || 0, budget: BUDGET, errors, available: storeAvailable(), total, limit: STORE_LIMIT, r2, r2All };
}
