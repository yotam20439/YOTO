import { AwsClient } from "aws4fetch";

/**
 * Cloudflare R2: a second, bigger home for the library's copies of the audio (10GB free, no download fees),
 * so Vercel Blob's 1GB stays free for recordings and uploads. On when these four are set in Vercel:
 * R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET. Without them everything stays in Vercel Blob.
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
  if (!r.ok) throw new Error(r.status === 404 ? "העותק השמור של הרצועה לא נמצא" : `R2 ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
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
