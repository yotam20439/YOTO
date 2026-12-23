/**
 * Library cards made from podcasts of the "Mishpacha" weekly (משפחה פודקאסט), hidden from the library at the admin's
 * request (23 Dec 2026). Their shows live on Podbean under the subdomains below (the "mishpacha" network list, 106 shows).
 * A card counts as theirs when one of its links or tracks points at one of those shows or at a Mishpacha site, or when
 * its name or a track's name says "משפחה פודקאסט" / Mishpacha, or names one of their distinctive children's shows.
 * Generic show names ("סיפורי סבתא", "זמן סיפור") are not matched by name alone: families use them for their own recordings.
 * Hiding only takes a card off the shelf (hidden_by='mishpacha'); cards already in families' Yoto are not touched.
 */
const SUBS = new Set(`osotesek bochrotbachaym katsaralaynian alhaperek bereihahistoria protokol chadaromanim mifgash mutarbeficha
imahotalemet hajunyurim lishmoashiduchim tasimbazman mihaish alanashim hacasefetsheloshi hashurahatachtona medabrotmehashetach
esekorbish mishapachakoratruachleshabat good-vibes sipureysavta cosshelosher mishpachabehindthetimes bondubon lelotzenzura
inyanshelkesef lieoftheland azamerbishvachin leitalech venishmartem baotlavod mashivharuach voshertsach shirinverachshin
hozrothabayta mishpachafourcast maaseleshabbat hashirimshhaavnu tshuvathamishkal shnaimafhooch macabismachot vehaeishmoshe
omkashelmachshava podprofesor mishpachathelearningcurve mefarnesot snaeivearnav ravesiach besodnevieicha leoram ledabernadlan
tzavhashaa meanyentasavta mishpachavotenotes mishpachamizrachtichon yeshivishcast mishpachamabatpnimi mishpachaemvaderech
mishpachabeinbnilebeini mishpachamoriverabi cashacharorecha mishpachahomefront mishpachazmanmilchama mishpachaziratlochama
mishpachaveiledreference mishpachayomanmilchama mishpachaochila mishpachashiurchofshi mishpachasofzman madabekeif mishpachadabrishir
mishpachamegalotmegilot mishpachamasamuzikali mishpachaboeinedaber mishpachamakeshift mishpachacanbonimchosen mishpachasipurchozer
mishpachatipusgavoha mishpachahafsakatesh mishpachaozrotlekafe mishpachalotishcach thebuilders-mishpacha mishpachaechadbedor
mishpachalevshelima mishpachaochelnefesh mishpachashnaimbocharim mishpachasodashelaguda mishpachaareshetsfateinu mishpachapitchili
mishpachabmachshavashniya mishpachabneialiya mishpachakachadhaadam mishpachamasatnefesh mishpachaagadayerushtalmit mishpachaqachinuch
mishpachaparenches mishpachakoachpnimi medabrimcalcala mishpachanigun mishpachaishaovedet mishpachalevelhaneshama mishpachakorasruach
take2mishpacha mishpachahebrew powerpoliticsmishpacha`.split(/\s+/).filter(Boolean));

const strip = (s: string) => String(s || "").replace(/[\u0591-\u05C7]/g, "").replace(/['׳`"״]/g, "").toLowerCase();
// their name, and children's shows whose names are theirs alone
const NAMES = /משפחה\s*פודקאסט|mishpacha|סנאי\s*וארנב|בון\s*דובון|טסים\s*בזמן|הכספת\s*של\s*אושי|הגוניורים|מדע\s*בכיף|ישיבישקאסט/i;

export function isMishpachaUrl(url: string) {
  try {
    const u = new URL(String(url).trim());
    const host = u.hostname.toLowerCase();
    if (/(^|\.)mishpacha\.(co\.il|com|org)$/.test(host) || host.includes("mishpacha")) return true;
    const m = host.match(/^([a-z0-9-]+)\.podbean\.com$/);
    if (m && SUBS.has(m[1])) return true;
    const f = host === "feed.podbean.com" && u.pathname.split("/")[1]?.toLowerCase();
    return !!(f && SUBS.has(f));
  } catch { return false; }
}
export const isMishpachaName = (s: string) => NAMES.test(strip(s));

/** Hides their cards from the library. Returns what was hidden (id and title), for the log and the admin's note. */
export async function hideMishpacha() {
  const { q } = await import("./db");
  const rows = await q("select id, title, about, links, tracks, hidden from library");
  const arr = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];
  const hit: { id: string; title: string; why: string; was: boolean }[] = [];
  for (const r of rows) {
    const links = arr(r.links), tracks = arr(r.tracks);
    const why = links.some(isMishpachaUrl) ? "link" : tracks.some((t) => isMishpachaUrl(t?.url)) ? "track link"
      : isMishpachaName(r.title) || isMishpachaName(r.about) ? "name" : tracks.some((t) => isMishpachaName(t?.title)) ? "track name" : "";
    if (!why) continue;
    hit.push({ id: r.id, title: r.title, why, was: !!r.hidden });
    if (!r.hidden) await q("update library set hidden=true, hidden_by='mishpacha' where id=$1", [r.id]);
  }
  return hit;
}
