import { AwsClient } from "aws4fetch";

/**
 * Cloudflare R2: where the site keeps its files (10GB free, no download fees): the library's copies of the audio,
 * files people upload, recordings from invite links, studio audio and backups. On when these four are set:
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET. Files from before the move (Dec 2026) may still be
 * in Vercel Blob; lib/files.ts reads those from there until they are copied over.
 */
export const r2Ready = () => !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET);

let client: AwsClient | null = null;
function c() {
  if (!client) client = new AwsClient({ accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!, service: "s3", region: "auto" });
  return client;
}
const url = (key: string) => `${process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${process.env.R2_BUCKET}/${key.split("/").map(encodeURIComponent).join("/")}`;

export async function r2Put(key: string, buf: Buffer, contentType: string) {
  const r = await c().fetch(url(key), { method: "PUT", body: new Uint8Array(buf), headers: { "Content-Type": contentType, "Content-Length": String(buf.length) } });
  if (!r.ok) throw new Error(`R2 ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
export async function r2Get(key: string): Promise<Buffer> {
  const r = await c().fetch(url(key));
  if (!r.ok) throw Object.assign(new Error(r.status === 404 ? "העותק השמור של הרצועה לא נמצא" : `R2 ${r.status}`), { status: r.status });
  return Buffer.from(await r.arrayBuffer());
}
export async function r2Exists(key: string): Promise<boolean> {
  const r = await c().fetch(url(key), { method: "HEAD" });
  if (r.status === 404) return false;
  if (!r.ok) throw new Error(`R2 ${r.status}`);
  return true;
}
/** How much is stored, in all or under a prefix (pages through the whole bucket). */
export async function r2Usage(prefix = ""): Promise<{ bytes: number; files: number }> {
  let bytes = 0, files = 0, token = "";
  const base = `${process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${process.env.R2_BUCKET}`;
  for (let i = 0; i < 100; i++) {
    const u = new URL(base);
    u.searchParams.set("list-type", "2");
    if (prefix) u.searchParams.set("prefix", prefix);
    if (token) u.searchParams.set("continuation-token", token);
    const r = await c().fetch(u.toString());
    if (!r.ok) throw new Error(`R2 ${r.status}`);
    const x = await r.text();
    for (const m of x.matchAll(/<Size>(\d+)<\/Size>/g)) { bytes += Number(m[1]); files++; }
    const t = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(x);
    if (!t || !/<IsTruncated>true<\/IsTruncated>/.test(x)) break;
    token = t[1].replace(/&amp;/g, "&");
  }
  return { bytes, files };
}
/** When the newest file under a prefix was written (ms), or null when there is none. */
export async function r2Newest(prefix: string): Promise<number | null> {
  let newest: number | null = null, token = "";
  const base = `${process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${process.env.R2_BUCKET}`;
  for (let i = 0; i < 20; i++) {
    const u = new URL(base);
    u.searchParams.set("list-type", "2");
    u.searchParams.set("prefix", prefix);
    if (token) u.searchParams.set("continuation-token", token);
    const r = await c().fetch(u.toString());
    if (!r.ok) throw new Error(`R2 ${r.status}`);
    const x = await r.text();
    for (const m of x.matchAll(/<LastModified>([^<]+)<\/LastModified>/g)) {
      const t = Date.parse(m[1]);
      if (!Number.isNaN(t) && (newest === null || t > newest)) newest = t;
    }
    const t = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(x);
    if (!t || !/<IsTruncated>true<\/IsTruncated>/.test(x)) break;
    token = t[1].replace(/&amp;/g, "&");
  }
  return newest;
}
/** A short-lived link straight to one stored file, so a browser can play it from R2 (with byte ranges, any size). */
export async function r2SignedUrl(key: string, seconds = 900): Promise<string> {
  const u = new URL(url(key));
  u.searchParams.set("X-Amz-Expires", String(seconds));
  const signed = await c().sign(u.toString(), { method: "GET", aws: { signQuery: true } });
  return signed.url;
}
export async function r2Del(key: string) {
  const r = await c().fetch(url(key), { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`R2 ${r.status}`);
}
/** A quick check that the keys work: write, read back and delete a tiny file. */
export async function r2Check(): Promise<string | null> {
  try {
    const k = `health/check-${Date.now()}.txt`;
    await r2Put(k, Buffer.from("ok"), "text/plain");
    const back = (await r2Get(k)).toString();
    await r2Del(k);
    return back === "ok" ? null : "הקובץ שנקרא לא תאם";
  } catch (e: any) { return String(e?.message || e).slice(0, 200); }
}

const xmlText = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

/** Every file under a prefix, with its size and when it was written (pages through the whole prefix). */
export async function r2List(prefix: string): Promise<{ key: string; size: number; modified: number }[]> {
  const out: { key: string; size: number; modified: number }[] = [];
  const base = `${process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`}/${process.env.R2_BUCKET}`;
  let token = "";
  for (let i = 0; i < 200; i++) {
    const u = new URL(base);
    u.searchParams.set("list-type", "2");
    u.searchParams.set("prefix", prefix);
    if (token) u.searchParams.set("continuation-token", token);
    const r = await c().fetch(u.toString());
    if (!r.ok) throw new Error(`R2 ${r.status}`);
    const x = await r.text();
    for (const m of x.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const key = /<Key>([\s\S]*?)<\/Key>/.exec(m[1]);
      if (!key) continue;
      out.push({ key: xmlText(key[1]), size: Number(/<Size>(\d+)<\/Size>/.exec(m[1])?.[1] || 0), modified: Date.parse(/<LastModified>([^<]+)<\/LastModified>/.exec(m[1])?.[1] || "") || 0 });
    }
    const t = /<NextContinuationToken>([^<]+)<\/NextContinuationToken>/.exec(x);
    if (!t || !/<IsTruncated>true<\/IsTruncated>/.test(x)) break;
    token = xmlText(t[1]);
  }
  return out;
}

/** A server-side copy of one file to another path in the same bucket (nothing passes through the site). */
export async function r2Copy(from: string, to: string) {
  const src = `/${process.env.R2_BUCKET}/${from.split("/").map(encodeURIComponent).join("/")}`;
  const r = await c().fetch(url(to), { method: "PUT", headers: { "x-amz-copy-source": src } });
  if (!r.ok) throw new Error(`R2 copy ${r.status}: ${(await r.text()).slice(0, 200)}`);
}
