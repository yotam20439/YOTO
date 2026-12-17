import { r2Ready, r2Get, r2Put, r2Del, r2Exists } from "./r2";

/**
 * Files outside the database, by their path (u/…, inv/…, studio/…, backups/…). New files go to Cloudflare R2.
 * Files saved before the move (Dec 2026) may still sit in Vercel Blob under the same path: they are read from there
 * while BLOB_READ_WRITE_TOKEN is set, and copyBlobsToR2 copies them over a few at a time.
 */
const vercelOn = () => !!process.env.BLOB_READ_WRITE_TOKEN;

async function vercelGet(p: string): Promise<Buffer | null> {
  const { get } = await import("@vercel/blob");
  const f = await get(p, { access: "private" }).catch(() => null);
  if (!f?.stream) return null;
  return Buffer.from(await new Response(f.stream).arrayBuffer());
}

export async function readAny(p: string, missing = "הקובץ לא נמצא"): Promise<Buffer> {
  if (r2Ready()) {
    try { return await r2Get(p); }
    catch (e: any) { if (e?.status !== 404) throw e; }
  }
  if (vercelOn()) { const b = await vercelGet(p); if (b) return b; }
  throw new Error(missing);
}

export async function dropAny(p: string) {
  if (r2Ready()) await r2Del(p).catch((e) => console.error("drop r2", p, e));
  if (vercelOn()) { const { del } = await import("@vercel/blob"); await del(p).catch(() => {}); }
}

const typeOf = (p: string) => /\.m4a$|\.mp4$/i.test(p) ? "audio/mp4" : /\.wav$/i.test(p) ? "audio/wav" : /\.ogg$/i.test(p) ? "audio/ogg" : /\.flac$/i.test(p) ? "audio/flac" : /\.mp3$/i.test(p) ? "audio/mpeg" : "application/octet-stream";

/**
 * Copies files still in Vercel Blob to R2 under the same path, a batch per call (the library's own copies move
 * separately, in shelf-store). The Vercel copies stay where they are as a backup. Returns how many are left.
 */
export async function copyBlobsToR2(max = 15): Promise<{ copied: number; left: number; bytesLeft: number }> {
  if (!r2Ready() || !vercelOn()) return { copied: 0, left: 0, bytesLeft: 0 };
  const { list } = await import("@vercel/blob");
  let copied = 0, left = 0, bytesLeft = 0, cursor: string | undefined;
  do {
    const r = await list({ cursor, limit: 1000 });
    for (const b of r.blobs) {
      if (b.pathname.startsWith("library/")) continue;
      if (await r2Exists(b.pathname).catch(() => true)) continue;
      if (copied >= max) { left++; bytesLeft += b.size; continue; }
      const buf = await vercelGet(b.pathname);
      if (!buf) continue;
      await r2Put(b.pathname, buf, typeOf(b.pathname));
      copied++;
    }
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return { copied, left, bytesLeft };
}

/** Once a round: keeps copying until nothing is left (remembered, so it stops asking Vercel afterwards). */
export async function copyRound() {
  if (!r2Ready() || !vercelOn()) return;
  const { one, q } = await import("./db");
  if (await one("select 1 from kv where k='blobs_copied'")) return;
  const r = await copyBlobsToR2();
  if (r.copied) console.log(`files: copied ${r.copied} from Vercel Blob to R2, ${r.left} left`);
  if (!r.left) await q("insert into kv(k,v) values('blobs_copied',$1) on conflict (k) do nothing", [Date.now()]);
}
