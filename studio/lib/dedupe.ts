import { q } from "./db";
import { safeFetch } from "./netguard";
import { isHebrewContent, hideHebrew } from "./region";

/**
 * Before someone builds a card, look for one like it that is already in the library: adding that one is instant,
 * saves storage, and still works when their own link has nothing we can download (YouTube, Spotify music, a protected page).
 */

export type Match = { id: string; title: string; tracks: number; reason: "link" | "tracks" | "name"; matched?: number; of?: number; score: number };

const parse = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];

/** Same page, however it was copied: no protocol, www, tracking parameters or trailing slash. */
export function normUrl(raw: string): string {
  try {
    const u = new URL(raw.trim());
    const keep = new URLSearchParams();
    for (const k of ["v", "list", "id", "p", "only"]) { const v = u.searchParams.get(k); if (v) keep.set(k, v); }
    const hash = /only=/.test(u.hash) ? u.hash : "";
    const path = decodeURIComponent(u.pathname).replace(/\/+$/, "").replace(/^\/intl-\w+(?=\/)/, "");
    return `${u.hostname.replace(/^(www|m|open)\./, "")}${path}${keep.toString() ? "?" + keep : ""}${hash}`.toLowerCase();
  } catch { return raw.trim().toLowerCase(); }
}

const STOP = new Set(["the", "and", "for", "with", "של", "עם", "את", "על", "גם", "או", "פרק", "פרקים", "episode", "ep", "podcast", "פודקאסט", "part", "חלק", "official", "audio", "video", "full"]);
export function words(s: string): string[] {
  return (s || "").toLowerCase().normalize("NFKC").replace(/[֑-ׇ]/g, "")
    .split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 2 && !STOP.has(w) && !/^\d{1,2}$/.test(w));
}
const normTitle = (s: string) => words(s).join(" ");

function sameTitle(a: string, b: string) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (Math.min(a.length, b.length) >= 8 && (a.includes(b) || b.includes(a))) return true;
  const A = new Set(a.split(" ")), B = new Set(b.split(" "));
  const inter = [...A].filter((w) => B.has(w)).length;
  return A.size >= 2 && B.size >= 2 && inter / Math.max(A.size, B.size) >= 0.75;
}

/** The name of what a link points to, for links whose audio we can't read. Quick and best-effort. */
export async function titleOf(url: string): Promise<string> {
  const ctl = AbortSignal.timeout(3500);
  try {
    if (/open\.spotify\.com|youtu\.?be/i.test(url)) {
      const api = /spotify/i.test(url) ? "https://open.spotify.com/oembed?url=" : "https://www.youtube.com/oembed?format=json&url=";
      const r = await fetch(api + encodeURIComponent(url), { signal: ctl });
      if (r.ok) return String((await r.json()).title || "");
    }
    const r = await safeFetch(url, { signal: ctl, headers: { "User-Agent": "Mozilla/5.0 (compatible; YotoStudio/1.0)", Accept: "text/html" }, redirect: "follow" });
    if (!r.ok || !/html/.test(r.headers.get("content-type") || "")) return "";
    const html = (await r.text()).slice(0, 200_000);
    const m = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i) || html.match(/<title[^>]*>([^<]+)/i);
    return m ? m[1].replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim() : "";
  } catch { return ""; }
}

/** Hebrew in Latin letters, the way people write it in addresses ("שירי חנוכה" ~ "shirei hanuka"): a rough key to compare. */
const TR: Record<string, string> = { "א": "", "ב": "b", "ג": "g", "ד": "d", "ה": "h", "ו": "v", "ז": "z", "ח": "h", "ט": "t", "י": "i", "כ": "k", "ך": "k", "ל": "l", "מ": "m", "ם": "m", "נ": "n", "ן": "n", "ס": "s", "ע": "", "פ": "p", "ף": "f", "צ": "tz", "ץ": "tz", "ק": "k", "ר": "r", "ש": "sh", "ת": "t" };
/** Skeleton of a word: consonants only, sounds that are written many ways folded together. */
export function skel(w: string) {
  let lat: string;
  if (/[\u05d0-\u05ea]/.test(w)) {
    // ו and י are mostly vowels, a final ה is silent, ג׳ is j and צ׳ is ch
    const h = w.replace(/[\u05f3']/g, "'").replace(/ג'/g, "j").replace(/צ'/g, "ch").replace(/ז'/g, "zh").replace(/ה$/, "");
    lat = [...h].map((c, i) => (c === "ו" || c === "י" ? (i === 0 ? (c === "ו" ? "v" : "y") : "") : TR[c] ?? c)).join("").replace(/'/g, "");
  } else lat = w.toLowerCase().replace(/h$/, "");
  return lat.replace(/ch|kh/g, "h").replace(/ph|f/g, "p").replace(/ck|c|q/g, "k").replace(/w/g, "v").replace(/tz|ts|z/g, "z").replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
}
const sameSkel = (a: string, b: string) => { const x = skel(a), y = skel(b); return x.length >= 3 && y.length >= 3 && (x === y || (Math.min(x.length, y.length) >= 4 && (x.startsWith(y) || y.startsWith(x)))); };

/** Words from the address itself (podcasts.apple.com/il/podcast/bedtime-stories/…), when the page gives nothing. */
const slugWords = (url: string) => { try { return words(decodeURIComponent(new URL(url).pathname).replace(/id\d+/g, "")); } catch { return []; } };

export async function findSimilar(o: { userId: string; links?: string[]; titles?: string[]; trackUrls?: string[]; names?: string[] }): Promise<Match[]> {
  const rows = await q(`select id, title, tracks, preview, links from library where not hidden and owner <> $1`, [o.userId]);
  const abroad = await hideHebrew().catch(() => false);
  const myLinks = new Set((o.links || []).filter(Boolean).map(normUrl));
  const myTrackUrls = new Set((o.trackUrls || []).filter(Boolean).map(normUrl));
  const myTitles = [...new Set((o.titles || []).map(normTitle).filter((t) => t.length >= 3))];
  const nameWords = [...new Set((o.names || []).flatMap(words))];
  const out: Match[] = [];
  for (const r of rows) {
    const tracks = parse(r.tracks), preview = parse(r.preview), links = parse(r.links);
    if (abroad && isHebrewContent({ title: r.title, tracks, preview })) continue;
    const list = (tracks.length ? tracks : preview) as { title: string; url?: string }[];
    const n = list.length;
    // 1. the very same link or episode files
    const theirs = new Set([...links, ...tracks.map((t: any) => t.url)].filter(Boolean).map((x: string) => normUrl(x)));
    if ([...myLinks].some((l) => theirs.has(l))) { out.push({ id: r.id, title: r.title, tracks: n, reason: "link", score: 1 }); continue; }
    // 2. mostly the same tracks
    if (myTitles.length || myTrackUrls.size) {
      const theirTitles = list.map((t) => normTitle(t.title));
      let hit = 0;
      const total = Math.max(myTitles.length, myTrackUrls.size);
      if (myTrackUrls.size) hit = tracks.filter((t: any) => t.url && myTrackUrls.has(normUrl(t.url))).length;
      if (myTitles.length) hit = Math.max(hit, myTitles.filter((t) => theirTitles.some((x) => sameTitle(t, x))).length);
      const share = hit / Math.max(1, total);
      if ((hit >= 2 && share >= 0.5) || (total === 1 && hit === 1)) { out.push({ id: r.id, title: r.title, tracks: n, reason: "tracks", matched: hit, of: total, score: 0.5 + share / 2 }); continue; }
    }
    // 3. the name of what they linked to sounds like this card
    if (nameWords.length) {
      const tw = new Set(words(r.title));
      // the same word, or the same word written in the other alphabet
      const shared = nameWords.filter((w) => tw.has(w) || [...tw].some((t) => sameSkel(w, t))).length;
      const share = shared / Math.max(1, Math.min(tw.size, nameWords.length));
      if ((shared >= 2 && share >= 0.6) || (shared === 1 && tw.size === 1 && [...tw][0].length >= 5)) out.push({ id: r.id, title: r.title, tracks: n, reason: "name", score: 0.3 * share });
    }
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 3);
}

/** For links typed on the new-card page: the same link, or the name the link's page carries. */
export async function similarForLinks(userId: string, links: string[]) {
  links = links.filter((l) => /^https?:\/\//i.test(l)).slice(0, 8);
  if (!links.length) return [];
  const names = (await Promise.all(links.map(async (l) => [await titleOf(l), slugWords(l).join(" ")].join(" ")))).filter((x) => x.trim());
  return findSimilar({ userId, links, names });
}

/** For a card being built: its links, the tracks found, and the names of links that gave nothing. */
export async function similarForJob(userId: string, jobId: string) {
  const sources = await q("select s.url, s.status, s.label from sources s join jobs j on j.id=s.job_id where s.job_id=$1 and j.user_id=$2", [jobId, userId]);
  if (!sources.length) return [];
  const items = await q("select title, url from items where job_id=$1 and url not like 'blob:%' limit 300", [jobId]);
  const failed = sources.filter((s) => s.status === "error");
  const names = (await Promise.all(failed.slice(0, 4).map(async (s) => [await titleOf(s.url), slugWords(s.url).join(" ")].join(" ")))).concat(sources.map((s) => s.label || ""));
  return findSimilar({ userId, links: sources.map((s) => s.url), titles: items.map((i) => i.title), trackUrls: items.map((i) => i.url), names });
}
