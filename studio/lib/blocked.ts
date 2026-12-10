/**
 * Content whose owners asked us not to use it. Links to it are refused when a card is made, its tracks are dropped
 * from any page or feed that carries them, and nothing of it can be shared to the library.
 * Sifriyat Pijama (PJ Library Israel): asked to remove their content, December 2026.
 */
// the message doesn't name the owner: they asked that their name not be used
export const BLOCKED_MSG = "לא ניתן לעשות שימוש בתוכן הזה מפאת זכויות יוצרים.";

const HOSTS = /(^|\.)(pjisrael\.org|pjlibrary\.org|sifriyatpijama\.org(\.il)?)$/i;
// their name, in the spellings people use (also with one yod, and in English)
const NAMES = /ספרי?ית\s*ה?פיג['׳`"]?מה|sifriyat\s*pijama|pj\s*library|\bpijama\b/i;
// how they label each story by age group: "(גנים)", "(קטנטנים בוגרים)", "(כיתות א׳-ב׳)" and so on
const AGES = /\((גנים|מעונות|פעוטות|קטנטנים(\s*(בוגרים|ופעוטות))?|כיתות\s*א['׳`]?\s*[-–]\s*ב['׳`]?)\)/;

// the same rules for SQL (Postgres regular expressions)
const NAMES_SQL = "ספרי?ית[[:space:]]*ה?פיג[''׳`\"]?מה|sifriyat[[:space:]]*pijama|pj[[:space:]]*library|\\mpijama\\M";
const AGES_SQL = "\\((גנים|מעונות|פעוטות|קטנטנים([[:space:]]*(בוגרים|ופעוטות))?|כיתות[[:space:]]*א[''׳`]?[[:space:]]*[-–][[:space:]]*ב[''׳`]?)\\)";

export class BlockedError extends Error {
  constructor() { super(BLOCKED_MSG); this.name = "BlockedError"; }
}

export function isBlockedUrl(url: string) {
  try { return HOSTS.test(new URL(String(url).trim()).hostname); } catch { return false; }
}

export const isBlockedName = (s: string) => NAMES.test(String(s || ""));

/** A single story of theirs, by its name (a YouTube video, an uploaded file): their name, or their age-group label. */
export const isBlockedTrack = (s: string) => NAMES.test(String(s || "")) || AGES.test(String(s || ""));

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
    const bad = tracks.map((t) => isBlockedUrl(t.url) || isBlockedTrack(t.title));
    const whole = isBlockedName(r.title) || links.some((l) => isBlockedUrl(l)) || (tracks.length > 0 && bad.every(Boolean));
    if (whole) {
      if (!r.hidden || stored.length) {
        await q("update library set hidden=true, hidden_by=null, links_error=$2 where id=$1", [r.id, "הוסר לבקשת בעלי הזכויות"]);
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

/**
 * Cards made through the site from blocked content, in families' Yoto accounts: at the rights holder's request they are
 * deleted from Yoto (or, when other tracks share the card, the blocked tracks are taken out and the card saved again),
 * and our records of them go too. Each family gets one note on the site saying what was removed and why.
 * Runs with the watch, a few cards a round, until none are left; a card whose Yoto delete fails is tried again next round.
 */
export async function purgeBlockedCards(limit = 12) {
  const { q, one } = await import("./db");
  const yoto = await import("./yoto");
  // their links; copies of library entries removed for them; and stories named as theirs (YouTube, uploaded files)
  const gone: string[] = (await q("select id from library where hidden and links_error = 'הוסר לבקשת בעלי הזכויות'")).map((r: any) => r.id);
  const BLOCK_SQL = `(i.url ~* 'pjisrael|pjlibrary|sifriyatpijama' or coalesce(i.title,'') ~* '${NAMES_SQL}' or coalesce(i.title,'') ~ '${AGES_SQL}'${gone.length ? ` or split_part(i.url, '/', 2) = any(array[${gone.map((g) => `'${g.replace(/'/g, "")}'`).join(",")}]::text[]) and i.url like 'libblob:r2:library/%'` : ""})`;
  // a card named after them is theirs as a whole, even its tracks with plain names
  const TITLE_SQL = `coalesce(c.title,'') ~* '${NAMES_SQL}'`;
  // a card the user made in the Yoto app and synced here is theirs, not made through the site: it is never deleted from Yoto.
  // It only leaves the site, unless the admin allowed that user to keep it here (settings 'keep_own_imports': user ids)
  const OWN = "(exists (select 1 from jobs j where j.id=c.job_id and j.imported) or c.yoto_source is not null)";
  const keep: string[] = JSON.parse((await one("select v from settings where k='keep_own_imports'"))?.v || "[]");
  const cards = await q(`select c.*, ${TITLE_SQL} as whole, ${OWN} as own_import from cards c
    where (${TITLE_SQL} or exists (select 1 from items i where i.job_id=c.job_id and i.card_idx=c.idx and ${BLOCK_SQL}))
      and not (${OWN} and c.user_id = any($2::text[])) order by c.created_at limit $1`, [limit, keep]);
  const removed = new Map<string, string[]>();
  const manual = new Map<string, string[]>(); // cards we couldn't reach in Yoto (the family's connection expired)
  for (const c of cards) {
    if (c.own_import) {
      await q("delete from items where job_id=$1 and card_idx=$2", [c.job_id, c.idx]);
      await q("delete from cards where id=$1", [c.id]);
      if (!(await one("select 1 from cards where job_id=$1", [c.job_id]))) await q("delete from jobs where id=$1", [c.job_id]);
      continue;
    }
    const owner = c.yoto_user || c.user_id;
    const rest = c.whole ? [] : await q(`select id, title, sha, info, icon from items i where job_id=$1 and card_idx=$2 and included and status='ready' and sha is not null and not ${BLOCK_SQL} order by pos`, [c.job_id, c.idx]);
    try {
      if (c.yoto_card_id && c.status === "done" && rest.length) {
        // other tracks on the card: save it again without the blocked ones
        const { publishCard } = await import("./publish");
        await publishCard(owner, c, rest.map((r: any) => ({ ...r, info: typeof r.info === "string" ? JSON.parse(r.info) : r.info })));
      } else if (c.yoto_card_id) {
        await yoto.deleteCard(owner, c.yoto_card_id).catch((e: any) => { if (!/404|not found/i.test(String(e?.message))) throw e; });
      }
    } catch (e) {
      if (!(e instanceof yoto.YotoAuthError)) { console.error("purge blocked card", c.id, e); continue; } // try again next round
      // no access to their Yoto any more: our records go, and the family is asked to delete the card themselves
      manual.set(c.user_id, [...(manual.get(c.user_id) || []), c.title]);
      await q("delete from items where job_id=$1 and card_idx=$2", [c.job_id, c.idx]);
      await q("delete from cards where id=$1", [c.id]);
      if (!(await one("select 1 from cards where job_id=$1", [c.job_id]))) await q("delete from jobs where id=$1", [c.job_id]);
      continue;
    }
    await q(`delete from items i where job_id=$1 and card_idx=$2 and ${BLOCK_SQL}`, [c.job_id, c.idx]);
    if (!rest.length) {
      await q("delete from items where job_id=$1 and card_idx=$2", [c.job_id, c.idx]);
      await q("delete from cards where id=$1", [c.id]);
      if (!(await one("select 1 from cards where job_id=$1", [c.job_id]))) await q("delete from jobs where id=$1", [c.job_id]);
    }
    removed.set(c.user_id, [...(removed.get(c.user_id) || []), c.title]);
  }
  // leftovers: blocked tracks and links in jobs that never became cards
  await q(`delete from items i where ${BLOCK_SQL} and not exists (select 1 from cards c where c.job_id=i.job_id and c.idx=i.card_idx)`);
  await q("delete from sources where url ~* 'pjisrael|pjlibrary|sifriyatpijama'");
  await q("delete from jobs j where not exists (select 1 from cards c where c.job_id=j.id) and not exists (select 1 from items i where i.job_id=j.id) and not exists (select 1 from sources s where s.job_id=j.id)");
  // hidden library entries of blocked content keep nothing of it
  await q(`update library set tracks=null, preview=null, cover_png=null, links=null, about='', stored=null, stored_bytes=0, title='(הוסר לבקשת בעלי הזכויות)'
           where hidden and (title ~* 'פיג''מה|פיג׳מה|pijama' or coalesce(links::text,'') ~* 'pjisrael' or coalesce(tracks::text,'') ~* 'pjisrael')`);
  // one note per family
  const admin = await one("select id from users where lower(email) = any($1) order by created_at limit 1", [(process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean)]);
  const { messageUser } = await import("./moderation");
  for (const [userId, titles] of removed) {
    const text = `לבקשת בעלי הזכויות, הסרנו מחשבון ה-Yoto שלכם ${titles.length === 1 ? "כרטיס שנוצר" : `${titles.length} כרטיסים שנוצרו`} מתוכן שאין לנו רשות להשתמש בו: ${titles.join(", ")}. מצטערים על אי הנוחות.`;
    await messageUser(admin?.id || userId, userId, text, "note").catch((e) => console.error("purge note", e));
  }
  for (const [userId, titles] of manual) {
    const text = `לבקשת בעלי הזכויות, אסור להשתמש בתוכן של ${titles.length === 1 ? "הכרטיס" : "הכרטיסים"}: ${titles.join(", ")}. החיבור ל-Yoto שלכם פג ולכן לא יכולנו למחוק ${titles.length === 1 ? "אותו" : "אותם"} בעצמנו: נבקש למחוק ${titles.length === 1 ? "אותו" : "אותם"} באפליקציית Yoto. מצטערים על אי הנוחות.`;
    await messageUser(admin?.id || userId, userId, text, "note").catch((e) => console.error("purge note", e));
  }
  return { done: removed.size, manual: manual.size, cards: cards.length };
}
