import { q, one } from "./db";
import { safeFetch } from "./netguard";

/**
 * The "podcast picture" cover: a card whose tracks come (mostly) from one podcast that has its own artwork in
 * its feed is drawn with that picture. The picture's address is kept on the source (sources.image) when the
 * feed is read; the picture itself is fetched only when a cover is drawn.
 */

/** The source whose picture a set of tracks should use: it has a picture and holds at least half of them. */
export async function artSourceFor(jobId: string, itemIds: string[]): Promise<string | null> {
  if (!itemIds.length) return null;
  const r = await one(
    `select s.id, count(*)::int as n from items i join sources s on s.id=i.source_id
     where i.job_id=$1 and i.id = any($2) and s.image is not null group by s.id order by n desc limit 1`,
    [jobId, itemIds]).catch(() => null);
  return r && Number(r.n) * 2 >= itemIds.length ? (r.id as string) : null;
}

/** The picture address for one of a person's job sources (for the live preview while choosing a cover). */
export async function sourceArtUrl(sourceId: string, userId: string): Promise<string | null> {
  const r = await one("select s.image from sources s join jobs j on j.id=s.job_id where s.id=$1 and j.user_id=$2", [sourceId, userId]).catch(() => null);
  return (r?.image as string) || null;
}

/** The picture address for a card that already exists: the podcast most of its tracks come from. */
export async function cardArtUrl(cardId: string): Promise<string | null> {
  const card = await one("select job_id, idx from cards where id=$1", [cardId]).catch(() => null);
  if (!card) return null;
  const ids = (await q("select id from items where job_id=$1 and card_idx=$2 and included", [card.job_id, card.idx]).catch(() => [])).map((r) => r.id as string);
  const src = await artSourceFor(card.job_id, ids);
  if (!src) return null;
  return ((await one("select image from sources where id=$1", [src]))?.image as string) || null;
}

const MAX = 6_000_000;
const cache = new Map<string, Buffer>();
/** The picture itself (PNG, JPEG, WebP or GIF), or null when it can't be fetched. Kept for a while per instance. */
export async function artBytes(url: string | null | undefined): Promise<Buffer | null> {
  if (!url) return null;
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const r = await safeFetch(url, { headers: { Accept: "image/*" }, signal: AbortSignal.timeout(10000) });
    if (!r.ok || Number(r.headers.get("content-length") || 0) > MAX) return null;
    const b = Buffer.from(await r.arrayBuffer());
    if (b.length > MAX || !imageType(b)) return null;
    if (cache.size >= 20) cache.delete(cache.keys().next().value!);
    cache.set(url, b);
    return b;
  } catch (e) { console.error("podcast art", url, e); return null; }
}

export function imageType(b: Buffer): string | null {
  if (b[0] === 0x89 && b[1] === 0x50) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b.subarray(0, 4).toString() === "RIFF" && b.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (b.subarray(0, 3).toString() === "GIF") return "image/gif";
  return null;
}

/** The podcast picture for a card set to the "podcast" cover, or null (the cover then falls back to a regular background). */
export async function cardArt(card: { id?: string; theme?: string | null }): Promise<Buffer | null> {
  if (card.theme !== "podcast" || !card.id) return null;
  return artBytes(await cardArtUrl(card.id));
}
