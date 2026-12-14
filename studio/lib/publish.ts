import { autoThemes } from "./variety";
import { q } from "./db";
import * as yoto from "./yoto";
import { chooseIcons, coverPng, iconPng, iconBytes, ICON_NAMES } from "./art";
import { publicIcons, chooseOfficial } from "./yoto-icons";

type Item = { id: string; title: string; sha: string | null; info: any; icon: string | null };
const valid = (ref: string | null | undefined) => !!ref && (ref.startsWith("y:") || ref.startsWith("p:") || ICON_NAMES.includes(ref));

/**
 * Sends a whole card to Yoto (create, or update in place when it already has a Yoto id):
 * every track keeps its icon if one was chosen, otherwise gets the best official icon, otherwise our pixel art.
 * Then draws the cover with the card's background (or the user's photo) and stores everything.
 */
export async function publishCard(userId: string, card: any, items: Item[]) {
  // a card that came in from the person's own Yoto is never changed by the site: not its content, icons or cover
  // (creating a new Yoto card from it, e.g. a split part, is fine: yoto_card_id is still empty then)
  if (card.yoto_card_id && card.id && await (await import("./yoto-import")).isImported(card.id)) throw new FromYotoLocked();
  // a card brought in from the Yoto app keeps the cover it has there, unless the person picked a background or a photo
  // for it on the site: the site may not have a copy of that cover (a big photo isn't copied), and drawing a new one
  // over a family's own picture is not ours to do
  const keepYotoCover = !card.photo && !card.theme && card.yoto_card_id && card.id
    && !!(await (await import("./db")).one("select 1 from cards c join jobs j on j.id=c.job_id where c.id=$1 and j.imported", [card.id]));
  let keptUrl: string | undefined;
  if (keepYotoCover) {
    try { keptUrl = (await yoto.getContent(userId, card.yoto_card_id))?.metadata?.cover?.imageL || undefined; }
    catch (e) { if (e instanceof yoto.YotoAuthError) throw e; }
  }
  if (!card.theme && !card.photo && !keptUrl) {
    card = { ...card, theme: (await autoThemes(userId, [card.title]))[0] };
    await q("update cards set theme=$2 where id=$1", [card.id, card.theme]);
  }
  const titles = items.map((x) => x.title);
  const art = chooseIcons(titles, card.title);
  const lib = await publicIcons(userId).catch(() => []);
  const auto = chooseOfficial(titles, card.title, lib);
  const names = items.map((x, i) => (valid(x.icon) ? x.icon! : auto[i] ? `y:${auto[i]!.id}` : art[i]));
  const refs = new Map<string, string>();
  for (const n of new Set(names)) refs.set(n, n.startsWith("y:") ? `yoto:#${n.slice(2)}` : await yoto.uploadIcon(userId, n.startsWith("p:") ? await iconBytes(n) : iconPng(n)));
  let cover: Buffer | null = null, coverUrl: string | undefined = keptUrl;
  if (!keptUrl) try {
    // a card added from the library keeps the cover its creator made, exactly as it was
    const podcastArt = card.photo ? null : await (await import("./podcast-art")).cardArt(card);
    cover = card.exact_cover && card.photo ? Buffer.from(card.photo, "base64") : await coverPng(card.title, "", art, card.title, { theme: card.theme || undefined, photo: card.photo ? Buffer.from(card.photo, "base64") : null, iconRefs: names, art: podcastArt });
    coverUrl = await yoto.uploadCover(userId, cover);
  } catch (e) { console.error("cover", e); }
  const cardId = await yoto.saveCard(userId, {
    cardId: card.yoto_card_id || undefined, title: card.title, coverUrl,
    tracks: items.map((x, i) => ({ title: x.title, sha: x.sha!, info: x.info, icon: refs.get(names[i]) })),
  });
  for (const [i, x] of items.entries()) await q("update items set icon=$2 where id=$1", [x.id, names[i]]);
  await q("update cards set status='done', yoto_card_id=$2, cover_png=coalesce($3, cover_png), icons=$4, updated_at=$5 where id=$1",
    [card.id, cardId, cover ? cover.toString("base64") : null, JSON.stringify(names), Date.now()]);
  // whose Yoto account the card lives in (a family member's cards live in the owner's)
  await q("update cards set yoto_user=coalesce(yoto_user,$2) where id=$1", [card.id, await (await import("./family")).yotoUserOf(userId)]);
  return cardId;
}

/** Thrown when something tries to rewrite a card that came in from the person's own Yoto. */
export class FromYotoLocked extends Error {
  constructor() { super("כרטיס שהגיע מה-Yoto שלכם נשאר בדיוק כמו שהוא: האתר לא משנה בו תוכן, אייקונים או כריכה."); }
}
