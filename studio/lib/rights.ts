import { q, one } from "./db";
import { isBlockedName, isBlockedTrack, isBlockedUrl } from "./blocked";

/**
 * A daily look over every card users made, for content that probably isn't theirs to use. It only reads the site's
 * own records (card and track names, sources and links), so it costs nothing and touches nobody's Yoto. It never
 * removes anything: it flags a card with its reasons, and tells the admin about new ones in the next summary.
 * A flag the admin marks as fine stays quiet from then on.
 */

export type Level = "high" | "medium" | "low";
export type Flag = { rule: string; level: Level; detail: string };

// paid audiobook and music services: their audio is never free to copy
const PAID_HOSTS = /(^|\.)(audible\.[a-z.]+|storytel\.[a-z.]+|spotify\.com|music\.apple\.com|deezer\.com|tidal\.com|music\.amazon\.[a-z.]+|e-vrit\.co\.il|booknet\.co\.il|simania\.co\.il|libro\.fm|scribd\.com|everand\.com|bookbeat\.[a-z.]+|nextory\.[a-z.]+|kobo\.com)$/i;

// brands and franchises whose songs and stories are sold, not shared (English and Hebrew spellings)
const BRANDS = [
  "disney", "דיסני", "pixar", "פיקסאר", "frozen", "פרוזן", "encanto", "אנקנטו", "moana", "מואנה", "lion king", "מלך האריות",
  "toy story", "צעצוע של סיפור", "peppa", "פפה פיג", "bluey", "בלואי", "paw patrol", "מפרץ ההרפתקאות", "cocomelon", "קוקומלון",
  "pinkfong", "baby shark", "בייבי שארק", "harry potter", "הארי פוטר", "gruffalo", "גרופלו", "minions", "מיניונים", "pokemon", "פוקימון",
  "sesame street", "רחוב סומסום", "ערוץ הופ", "hop channel", "nick jr", "ניקלודיאון", "nickelodeon", "dreamworks", "דרימוורקס",
  "super simple songs", "little baby bum", "יובל המבולבל", "רינת גבאי",
];
// signs of a commercial recording rather than a podcast or a home recording
const COMMERCIAL = /official (music )?video|official audio|\bvevo\b|lyric(s)? video|קליפ רשמי|הקליפ הרשמי|full album|אלבום מלא|soundtrack|פסקול|\bost\b|מתוך הסרט|audiobook|ספר שמע|ספר מוקלט/i;
// tracks named the way a ripped CD names them
const RIPPED = /^(track|רצועה)\s*0?\d+\b|\b(cd|disc)\s*\d\b/i;

const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const norm = (s: string) => String(s || "").toLowerCase();

/** The extra words the admin added on the all-cards page. */
export async function extraWords(): Promise<string[]> {
  const r = await one("select v from settings where k='rights_words'").catch(() => null);
  return String(r?.v || "").split(/[\n,]+/).map((w) => w.trim().toLowerCase()).filter((w) => w.length >= 2);
}

/** The reasons a card looks like someone else's paid content. */
export function judge(card: { title: string }, items: { title: string; url: string; kind: string }[], links: string[], words: string[]): Flag[] {
  const out: Flag[] = [];
  const titles = [card.title, ...items.map((i) => i.title)];
  const allLinks = [...links, ...items.map((i) => i.url).filter((u) => /^https?:/.test(u))];

  const held = titles.filter((t) => isBlockedName(t) || isBlockedTrack(t));
  if (held.length || allLinks.some(isBlockedUrl))
    out.push({ rule: "holders", level: "high", detail: `תוכן שבעלי הזכויות ביקשו להוריד${held.length ? `: "${held[0]}"` : ""}` });

  // a Spotify podcast (a show or an episode) is played from the podcast's public feed: that's fine; songs, albums and playlists aren't
  const isPaid = (u: string) => PAID_HOSTS.test(host(u)) && !(/spotify\.com$/.test(host(u)) && /\/(show|episode)\//.test(u));
  const paid = [...new Set(allLinks.filter(isPaid).map(host))];
  if (paid.length) out.push({ rule: "paid", level: "high", detail: `קישור לשירות בתשלום: ${paid.join(", ")}` });

  const hay = norm(titles.join(" \n "));
  const brands = [...new Set([...BRANDS, ...words].filter((b) => hay.includes(b.toLowerCase())))];
  if (brands.length) out.push({ rule: "brand", level: "medium", detail: `שם מסחרי: ${brands.slice(0, 4).join(", ")}` });

  // a commercial recording only matters where the audio itself was copied: YouTube, an uploaded file, or a link
  const copied = items.filter((i) => i.kind === "youtube" || /^(blob|upload):/.test(i.url) || /^https?:/.test(i.url));
  const comm = copied.filter((i) => COMMERCIAL.test(i.title));
  if (comm.length) out.push({ rule: "commercial", level: "medium", detail: `נראה כמו הקלטה מסחרית: "${comm[0].title}"${comm.length > 1 ? ` ועוד ${comm.length - 1}` : ""}` });

  const uploads = items.filter((i) => /^(blob|upload):/.test(i.url));
  const ripped = uploads.filter((i) => RIPPED.test(i.title));
  if (ripped.length >= 3) out.push({ rule: "ripped", level: "low", detail: `${ripped.length} קבצים בשמות של דיסק מועתק ("${ripped[0].title}")` });
  return out;
}

/** Looks over every card. Returns how many cards are flagged, and how many of them are new since the last look. */
export async function scanRights(): Promise<{ cards: number; flagged: number; fresh: number }> {
  const words = await extraWords();
  const cards = await q("select id, title, job_id, idx from cards where status='done'");
  const jobs = [...new Set(cards.map((c: any) => c.job_id))];
  const items = jobs.length ? await q("select job_id, card_idx, title, url, kind from items where job_id = any($1) and included and status='ready'", [jobs]) : [];
  const sources = jobs.length ? await q("select job_id, url from sources where job_id = any($1)", [jobs]) : [];
  const its = new Map<string, any[]>(); for (const i of items) { const k = `${i.job_id}:${i.card_idx}`; (its.get(k) || its.set(k, []).get(k)!).push(i); }
  const src = new Map<string, string[]>(); for (const s of sources) if (/^https?:/.test(s.url)) (src.get(s.job_id) || src.set(s.job_id, []).get(s.job_id)!).push(s.url);

  let flagged = 0;
  const fresh: { title: string; detail: string }[] = [];
  const seen: string[] = [];
  for (const c of cards) {
    const flags = judge({ title: String(c.title) }, its.get(`${c.job_id}:${c.idx}`) || [], src.get(c.job_id) || [], words);
    if (flags.length) flagged++;
    for (const f of flags) {
      seen.push(`${c.id}:${f.rule}`);
      const r = await one(`insert into rights_flags(card_id, rule, level, detail) values($1,$2,$3,$4)
        on conflict (card_id, rule) do update set level=$3, detail=$4, seen_at=now() returning (xmax = 0) as added`, [c.id, f.rule, f.level, f.detail]);
      if (r?.added && f.level !== "low") fresh.push({ title: c.title, detail: f.detail });
    }
  }
  // a reason that no longer applies (the card changed or is gone) goes away; a card the admin cleared stays cleared
  await q("delete from rights_flags where status='new' and not ((card_id || ':' || rule) = any($1))", [seen]);
  await q("delete from rights_flags where card_id not in (select id from cards)");
  await q("insert into kv(k,v) values('rights_scan',$1) on conflict (k) do update set v=$1", [Date.now()]);
  if (fresh.length) {
    const { notifyAdmins } = await import("./push");
    const cardsN = new Set(fresh.map((f) => f.title)).size;
    await notifyAdmins({ title: `🛡️ ${cardsN === 1 ? "כרטיס אחד חשוד" : `${cardsN} כרטיסים חשודים`} בהפרת זכויות יוצרים`,
      body: fresh.slice(0, 3).map((f) => `"${f.title}": ${f.detail}`).join(" · "), url: "/admin/cards?suspect=1", tag: "rights" });
  }
  return { cards: cards.length, flagged, fresh: fresh.length };
}

/** The open flags of every card, for the all-cards page. */
export async function openFlags(): Promise<Map<string, Flag[]>> {
  const m = new Map<string, Flag[]>();
  for (const r of await q("select card_id, rule, level, detail from rights_flags where status='new' order by level")) {
    if (!m.has(r.card_id)) m.set(r.card_id, []);
    m.get(r.card_id)!.push({ rule: r.rule, level: r.level, detail: r.detail });
  }
  return m;
}
