/**
 * Content whose owners asked us not to use it. Links to it are refused when a card is made, its tracks are dropped
 * from any page or feed that carries them, and nothing of it can be shared to the library.
 * Sifriyat Pijama (PJ Library Israel): asked to remove their content, December 2026.
 */
export const BLOCKED_MSG = "לא ניתן לעשות שימוש בתכנים של ספריית פיג'מה מפאת זכויות יוצרים.";

const HOSTS = /(^|\.)(pjisrael\.org|pjlibrary\.org|sifriyatpijama\.org(\.il)?)$/i;
const NAMES = /ספריית\s*פיג['׳`"]?מה|sifriyat\s*pijama|pj\s*library/i;

export class BlockedError extends Error {
  constructor() { super(BLOCKED_MSG); this.name = "BlockedError"; }
}

export function isBlockedUrl(url: string) {
  try { return HOSTS.test(new URL(String(url).trim()).hostname); } catch { return false; }
}

export const isBlockedName = (s: string) => NAMES.test(String(s || ""));

/** The links in a list that point at blocked content. */
export const blockedLinks = (urls: string[]) => urls.filter(isBlockedUrl);

/**
 * Takes blocked content off the shelf: an entry that is blocked as a whole is hidden (and its saved copy deleted);
 * blocked tracks inside another entry are removed from it, with their saved copies. Runs with the periodic watch.
 */
export async function purgeBlocked() {
  const { q } = await import("./db");
  const { drop, forget } = await import("./shelf-store");
  const rows = await q("select id, title, links, tracks, stored, hidden from library");
  const arr = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];
  for (const r of rows) {
    const tracks = arr(r.tracks), links = arr(r.links), stored = arr(r.stored);
    const bad = tracks.map((t) => isBlockedUrl(t.url) || isBlockedName(t.title));
    const whole = isBlockedName(r.title) || links.some((l) => isBlockedUrl(l)) || (tracks.length > 0 && bad.every(Boolean));
    if (whole) {
      if (!r.hidden || stored.length) {
        await q("update library set hidden=true, links_error=$2 where id=$1", [r.id, "הוסר לבקשת בעלי הזכויות"]);
        await forget(r.id);
      }
      continue;
    }
    if (!bad.some(Boolean)) continue;
    const keep = tracks.filter((_, i) => !bad[i]);
    // saved copies line up with the tracks; when they don't, match by title
    const badTitles = new Set(tracks.filter((_, i) => bad[i]).map((t) => t.title));
    const aligned = stored.length === tracks.length;
    const gone = stored.filter((s, i) => (aligned ? bad[i] : badTitles.has(s.title)));
    const stay = stored.filter((s) => !gone.includes(s));
    await q("update library set tracks=$2, stored=$3, stored_bytes=$4 where id=$1",
      [r.id, JSON.stringify(keep), stored.length ? JSON.stringify(stay) : null, stay.reduce((a, s) => a + Number(s.bytes || 0), 0)]);
    await drop(gone.map((s) => s.path)).catch(() => {});
  }
}
