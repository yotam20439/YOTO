import { q, one } from "./db";
import { safeFetch } from "./netguard";

/**
 * The "podcast picture" cover: a card whose tracks come (mostly) from one podcast that has its own artwork in
 * its feed is drawn with that picture. The picture's address is kept on the source (sources.image) when the
 * feed is read; the picture itself is fetched only when a cover is drawn.
 *
 * - New cards made from such a podcast get it automatically (on "automatic").
 * - Library cards made from a podcast are redrawn with it once (background pass, libraryArtPass).
 * - A person's own existing cards are never changed by the site: they're offered the new cover, and only if they
 *   press the button is the cover (and nothing else: not the tracks, their icons or the name) replaced (switchCover).
 */

/** The source that holds the most of these tracks (at least half of them), with its picture if known. */
async function mainSource(jobId: string, itemIds: string[]) {
  if (!itemIds.length) return null;
  const r = await one(
    `select s.id, s.url, s.label, s.image, s.art_checked, count(*)::int as n from items i join sources s on s.id=i.source_id
     where i.job_id=$1 and i.id = any($2) group by s.id order by n desc limit 1`, [jobId, itemIds]).catch(() => null);
  return r && Number(r.n) * 2 >= itemIds.length ? r : null;
}

/** The source whose picture a set of tracks should use: it has a picture and holds at least half of them. */
export async function artSourceFor(jobId: string, itemIds: string[]): Promise<string | null> {
  const s = await mainSource(jobId, itemIds);
  return s?.image ? (s.id as string) : null;
}

/** The picture address for one of a person's job sources (for the live preview while choosing a cover). */
export async function sourceArtUrl(sourceId: string, userId: string): Promise<string | null> {
  const r = await one("select s.image from sources s join jobs j on j.id=s.job_id where s.id=$1 and j.user_id=$2", [sourceId, userId]).catch(() => null);
  return (r?.image as string) || null;
}

const isPodcast = (label: any) => /^פודקאסט/.test(String(label || ""));

/**
 * Reads a podcast source's feed once more just for its picture (sources resolved before the picture was kept).
 * Every source with the same address gets the answer, and is not asked again.
 */
async function fillSourceArt(url: string): Promise<string | null> {
  let image: string | null = null;
  try { const { resolveSource } = await import("./sources"); const r = await resolveSource(url); if (r.kind === "online") image = r.image || null; } catch {}
  await q("update sources set image=coalesce(image,$2), art_checked=$3 where url=$1", [url, image, Date.now()]);
  return image;
}

/**
 * The picture address for a card that already exists: the podcast most of its tracks come from, or, for a card added
 * from the library, the picture its library card has. `fill` reads the feed when the picture isn't known yet.
 */
export async function cardArtUrl(cardId: string, fill = false): Promise<string | null> {
  const card = await one("select c.job_id, c.idx, j.lib from cards c join jobs j on j.id=c.job_id where c.id=$1", [cardId]).catch(() => null);
  if (!card) return null;
  if (card.lib) {
    const e = await one("select art from library where id=$1", [card.lib]).catch(() => null);
    if (e?.art) return e.art as string;
  }
  const ids = (await q("select id from items where job_id=$1 and card_idx=$2 and included", [card.job_id, card.idx]).catch(() => [])).map((r) => r.id as string);
  const s = await mainSource(card.job_id, ids);
  if (!s) return null;
  if (s.image) return s.image as string;
  if (fill && !s.art_checked && isPodcast(s.label)) return fillSourceArt(s.url);
  return null;
}

const MAX = 6_000_000;
const cache = new Map<string, Buffer>();
/** The picture itself (PNG, JPEG, WebP or GIF), or null when it can't be fetched. Kept for a while per instance. */
export async function artBytes(url: string | null | undefined): Promise<Buffer | null> {
  if (!url) return null;
  const hit = cache.get(url);
  if (hit) return hit;
  try {
    const r = await safeFetch(url, { headers: { Accept: "image/jpeg,image/png,image/gif;q=0.9" }, signal: AbortSignal.timeout(10000) });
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
  // WebP and AVIF are left out: the cover renderer doesn't draw them, and the cover would come out blank
  if (b.subarray(0, 3).toString() === "GIF") return "image/gif";
  return null;
}

/** The podcast picture for a card set to the "podcast" cover, or null (the cover then falls back to a regular background). */
export async function cardArt(card: { id?: string; theme?: string | null }): Promise<Buffer | null> {
  if (card.theme !== "podcast" || !card.id) return null;
  return artBytes(await cardArtUrl(card.id, true));
}

/* ---------- the library: cards made from a podcast get its picture, once ---------- */

/**
 * Library cards that use another picture than their feed's, at the site owner's request. Sodot HaTeva (Ilana Dahan):
 * the picture on her own site is newer than the one in her podcast feed (14 Dec 2026). A JPEG from her site's images.
 */
export const ART_OVERRIDES: Record<string, string> = {
  "l_ZMXMGuAR_-17zXGi": "https://static.wixstatic.com/media/2a7c6e_fd37b42112d947598640ce3111d92a7b~mv2.webp/v1/fill/w_1000,h_1000,al_c,q_90/sodot.jpg",
};

/** The one podcast feed a library card's links point to (every link gives the same picture), and that picture. */
async function libraryArtUrl(e: any): Promise<string | null> {
  if (e.source_card) return cardArtUrl(e.source_card, true);
  const links: string[] = (typeof e.links === "string" ? JSON.parse(e.links) : e.links) || [];
  if (!links.length || links.length > 3) return null;
  const { resolveSource } = await import("./sources");
  let art: string | null = null;
  for (const l of links) {
    let img: string | null = null;
    try { const r = await resolveSource(l); if (r.kind === "online") img = r.image || null; } catch {}
    if (!img || (art && img !== art)) return null;
    art = img;
  }
  return art;
}

/**
 * Background pass: each round looks at a few library cards not looked at yet. A card made from a podcast with its own
 * picture gets the podcast-picture cover on the site (its name, tracks and icons stay as they are). Copies that people
 * already added to their Yoto keep the cover they have: they're the person's own cards.
 */
export async function libraryArtPass(limit = 5) {
  // cards that can come from a podcast first, the most added first
  const rows = await q(`select id, title, links, source_card, tracks, preview from library
      where art_checked is null or (id = any($2::text[]) and art is distinct from ($3::jsonb ->> id))
      order by (links is not null or source_card is not null) desc, adds desc, created_at limit $1`, [limit, Object.keys(ART_OVERRIDES), JSON.stringify(ART_OVERRIDES)]).catch(() => []);
  for (const e of rows) {
    try {
      // a picture chosen for this card, else the feed's (also when the chosen one can't be fetched)
      let url: string | null = ART_OVERRIDES[e.id] || null;
      let art = await artBytes(url);
      if (!art) { url = await libraryArtUrl(e); art = await artBytes(url); }
      if (url && art) {
        const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];
        const list = parse(e.tracks).length ? parse(e.tracks) : parse(e.preview);
        const { drawCover } = await import("./library");
        const cover = await drawCover(e.title, "podcast", list.map((t) => t.icon || "").filter(Boolean), list.map((t) => t.title).filter(Boolean), null, art);
        await q("update library set theme='podcast', art=$2, cover_png=$3, art_checked=$4 where id=$1", [e.id, url, cover, Date.now()]);
      } else await q("update library set art_checked=$2 where id=$1", [e.id, Date.now()]);
    } catch (err) {
      console.error("library art", e.id, err);
      await q("update library set art_checked=$2 where id=$1", [e.id, Date.now()]).catch(() => {});
    }
  }
}

/** Background pass: podcast sources resolved before pictures were kept get their picture (a few feeds per round). */
export async function sourceArtPass(limit = 5) {
  const rows = await q(`select distinct url from sources where image is null and art_checked is null and label like 'פודקאסט%' limit $1`, [limit]).catch(() => []);
  for (const r of rows) await fillSourceArt(r.url).catch((e) => console.error("source art", r.url, e));
}

/* ---------- a person's own cards: offered, never changed without their press ---------- */

/** Cards of this person that can take the podcast-picture cover: made on the site, in Yoto, not on it already. */
export async function eligibleCards(userId: string, onlyCard?: string): Promise<{ id: string; title: string }[]> {
  const rows = await q(`select c.id, c.title from cards c join jobs j on j.id=c.job_id
      where c.user_id=$1 and c.status='done' and c.yoto_card_id is not null and not j.imported and not coalesce(j.mix,false)
        and coalesce(c.theme,'') <> 'podcast' and (c.photo is null or coalesce(c.exact_cover,false))
        and ($2::text is null or c.id=$2)
      order by c.created_at desc`, [userId, onlyCard || null]).catch(() => []);
  const out: { id: string; title: string }[] = [];
  // one card (its edit page): its podcast's picture is looked up right away if the background pass hasn't yet
  for (const r of rows) if (await cardArtUrl(r.id, !!onlyCard)) out.push({ id: r.id, title: r.title });
  return out;
}

/** The new cover for one of the person's cards, drawn with its own name and its own icons (nothing saved). */
export async function newCoverFor(cardId: string): Promise<Buffer | null> {
  const c = await one("select * from cards where id=$1", [cardId]);
  if (!c) return null;
  const art = await artBytes(await cardArtUrl(cardId, true));
  if (!art) return null;
  const items = await q("select title, icon from items where job_id=$1 and card_idx=$2 and included order by pos", [c.job_id, c.idx]);
  const names: string[] = (typeof c.icons === "string" ? JSON.parse(c.icons) : c.icons) || items.map((x: any) => x.icon).filter(Boolean);
  const { coverPng, chooseIcons } = await import("./art");
  const titles = items.map((x: any) => x.title);
  return coverPng(c.title, "", chooseIcons(titles.length ? titles : [c.title], c.title), c.title, { theme: "podcast", art, iconRefs: names });
}

export class NotEligible extends Error {}

/**
 * The person pressed "switch to the new cover" for one of their cards. Only the cover changes: the card is read from
 * Yoto and saved back exactly as it is (its chapters, tracks, icons, name and the rest of its details), with the new
 * cover in place of the old one. On the site the card remembers the choice, so a later edit keeps the new cover.
 */
export async function switchCover(userId: string, cardId: string) {
  const c = await one("select * from cards where id=$1 and user_id=$2", [cardId, userId]);
  if (!c || !(await eligibleCards(userId, cardId)).length) throw new NotEligible("אי אפשר להחליף את הכריכה של הכרטיס הזה");
  const cover = await newCoverFor(cardId);
  if (!cover) throw new NotEligible("לא הצלחנו להביא את התמונה של הפודקאסט. אפשר לנסות שוב מאוחר יותר.");
  const yoto = await import("./yoto");
  const owner = c.yoto_user || c.user_id;
  const card = await yoto.getContent(owner, c.yoto_card_id);
  if (!card?.cardId) throw new NotEligible("הכרטיס לא נמצא ב-Yoto");
  const metadata = { ...(card.metadata || {}), cover: { ...(card.metadata?.cover || {}), imageL: await yoto.uploadCover(owner, cover) } };
  await yoto.postContent(owner, { cardId: card.cardId, title: card.title, content: card.content || {}, metadata });
  await q("update cards set cover_png=$2, theme='podcast', photo=null, exact_cover=false, updated_at=$3 where id=$1", [cardId, cover.toString("base64"), Date.now()]);
}

/**
 * Once, after every old podcast source has been looked at: a post at the top of the home page (no push) for the people
 * who have cards that can take the new cover, linking to /podcast-covers. Worded and approved by the site's owner.
 */
export async function announceOnce() {
  if (await one("select 1 from kv where k='podcast_cover_post'")) return;
  const left = await one(`select 1 from sources where image is null and art_checked is null and label like 'פודקאסט%' limit 1`);
  if (left) return;
  if (!(await one("insert into kv(k,v) values('podcast_cover_post',$1) on conflict (k) do nothing returning v", [Date.now()]))) return;
  const candidates = await q(`select distinct c.user_id from cards c join jobs j on j.id=c.job_id
      where c.status='done' and c.yoto_card_id is not null and not j.imported and coalesce(c.theme,'') <> 'podcast'`);
  const users: string[] = [];
  for (const r of candidates) if ((await eligibleCards(r.user_id)).length) users.push(r.user_id);
  if (!users.length) return;
  await q("insert into posts(title, body, icon, url, audience, in_feed) values($1,$2,'palette','/podcast-covers',$3,true)", [
    "כריכה חדשה לכרטיסי הפודקאסט שלכם",
    "כרטיסים מפודקאסט שיש לו תמונה משלו יכולים לקבל עכשיו כריכה עם התמונה של הפודקאסט. זה לבחירתכם: רק הכריכה מתחלפת, והרצועות, האייקונים והשם נשארים כמו שהם. כרטיס שלא תחליפו לא ישתנה.",
    JSON.stringify({ users }),
  ]);
}
