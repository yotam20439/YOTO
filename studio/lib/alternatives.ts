import { q } from "./db";
import { isYouTube } from "./sources";

/**
 * For a YouTube link we can't download: what it is (YouTube's public oEmbed), and where the same content
 * may be found in sources we can download from – podcasts in Apple's public directory, and our own library.
 */
export type Alt = { kind: "show" | "episode" | "library"; title: string; show?: string; art?: string; link: string; why: string };
export type AltResult = { url: string; title: string; author: string; alts: Alt[] };

const norm = (x: string) => String(x || "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const NOISE = new Set(["official", "video", "audio", "lyrics", "hd", "4k", "full", "קליפ", "רשמי", "הקליפ", "הרשמי", "מלא", "המלא", "ברצף", "לילדים", "ילדים", "שירי", "שירים", "פרק", "חלק", "the", "and", "for", "kids", "songs", "song", "with", "של", "עם", "את"]);
const words = (x: string) => norm(x).split(" ").filter((w) => w.length > 1 && !/^\d+$/.test(w));
const keyWords = (x: string) => words(x).filter((w) => !NOISE.has(w));

/** "Title | Channel – more stuff (Official Video) 🎵" → "Title" */
export function cleanTitle(t: string) {
  return String(t || "").replace(/\(.*?\)|\[.*?\]/g, " ").replace(/[\u{1F300}-\u{1FAFF}☀-➿]/gu, " ").split(/\s+[|•·]\s+|\s+[-–—]\s+/)[0].replace(/\s+/g, " ").trim();
}

function overlap(a: string, b: string) {
  const A = new Set(keyWords(a)), B = keyWords(b);
  if (!A.size || !B.length) return 0;
  let k = 0;
  for (const w of B) if (A.has(w)) k++;
  return k / Math.min(A.size, B.length);
}

async function oembed(url: string): Promise<{ title: string; author: string }> {
  try {
    const u = new URL(url);
    const list = u.searchParams.get("list");
    const target = list && !list.startsWith("RD") && !u.searchParams.get("v") ? `https://www.youtube.com/playlist?list=${list}` : url;
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(target)}`, { signal: AbortSignal.timeout(8000) });
    if (r.ok) { const d = await r.json(); return { title: String(d.title || ""), author: String(d.author_name || "") }; }
  } catch {}
  const m = url.match(/youtube\.com\/@([^/?#]+)/);
  return { title: "", author: m ? decodeURIComponent(m[1]) : "" };
}

async function itunes(params: Record<string, string>): Promise<any[]> {
  const out: any[] = [];
  for (const country of ["IL", "US"]) {
    try {
      const r = await fetch(`https://itunes.apple.com/search?${new URLSearchParams({ media: "podcast", limit: "15", country, ...params })}`, { signal: AbortSignal.timeout(9000) });
      if (r.ok) out.push(...((await r.json()).results || []));
    } catch {}
    if (out.length >= 10) break;
  }
  return out;
}

export async function findAlternatives(url: string): Promise<AltResult> {
  const { title, author } = await oembed(url);
  const t = cleanTitle(title);
  const alts: (Alt & { score: number })[] = [];
  const seen = new Set<string>();
  const push = (a: Alt, score: number) => { if (score <= 0 || seen.has(a.link)) return; seen.add(a.link); alts.push({ ...a, score }); };

  const terms = [...new Set([author, t, author && t ? `${author} ${t}` : ""].map((x) => x.trim()).filter((x) => x.length > 1))];
  const [shows, eps] = await Promise.all([
    Promise.all(terms.slice(0, 2).map((term) => itunes({ entity: "podcast", term }))).then((x) => x.flat()),
    t ? itunes({ entity: "podcastEpisode", term: t }) : Promise.resolve([]),
  ]);

  for (const s of shows) {
    if (!s.feedUrl) continue;
    const byAuthor = author ? Math.max(overlap(author, s.collectionName), overlap(author, s.artistName)) : 0;
    const byTitle = t ? overlap(t, s.collectionName) : 0;
    const score = Math.max(byAuthor * 1.1, byTitle);
    if (score >= 0.5) push({ kind: "show", title: s.collectionName, show: s.artistName, art: s.artworkUrl100, link: s.collectionViewUrl || s.feedUrl,
      why: byAuthor >= byTitle ? `פודקאסט של ${author}` : "פודקאסט עם שם דומה" }, score);
  }
  for (const e of eps) {
    const score = t ? overlap(t, e.trackName) : 0;
    if (score >= 0.6 && e.trackViewUrl) push({ kind: "episode", title: e.trackName, show: e.collectionName, art: e.artworkUrl160 || e.artworkUrl60, link: e.trackViewUrl, why: "פרק בפודקאסט עם אותו שם" }, score + 0.15);
  }
  // our own library (only cards that aren't from YouTube are on the shelf)
  try {
    const rows = await q("select id, title, about from library where not hidden order by adds desc limit 300");
    for (const r of rows) {
      const score = Math.max(t ? overlap(t, r.title) : 0, author ? overlap(author, r.title) : 0);
      if (score >= 0.6) push({ kind: "library", title: r.title, link: `/library?q=${encodeURIComponent(r.title)}`, why: "כרטיס מוכן בספרייה" }, score + 0.1);
    }
  } catch {}

  alts.sort((a, b) => b.score - a.score);
  return { url, title: title || "קישור מיוטיוב", author, alts: alts.slice(0, 6).map(({ score, ...a }) => a) };
}

export const youtubeLines = (text: string) => text.split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x) && isYouTube(x));
