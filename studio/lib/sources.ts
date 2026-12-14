import { XMLParser } from "fast-xml-parser";
import { safeFetch } from "./netguard";

export type FoundItem = { title: string; url: string; duration: number; bytes: number };
export type Resolved =
  | { kind: "youtube"; label: string }
  | { kind: "online"; label: string; items: FoundItem[]; note?: string; image?: string };

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const AUDIO_RE = /\.(mp3|m4a|aac|ogg|oga|wav)(\?|#|$)/i;

export function isYouTube(url: string) {
  return /(^|[./])youtube\.com\/|youtu\.be\//i.test(url);
}
export function isAudioUrl(url: string) {
  try { return AUDIO_RE.test(new URL(url).pathname) || /\/audio\.mp3/i.test(url); } catch { return false; }
}

function decode(s: string) {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
}
const stripTags = (s: string) => decode(s.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

export function cleanTitle(t: string) {
  return decode(t)
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
    .replace(/\s*[|–-]\s*(official (music )?video|lyrics?|super simple songs|cocomelon)\s*$/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}
function titleFromUrl(u: string) {
  try {
    const seg = decodeURIComponent(new URL(u).pathname.split("/").filter(Boolean).pop() || "");
    return seg.replace(/\.[a-z0-9]+$/i, "").replace(/[-_]+/g, " ").replace(/\b(final|mix|new|sagir)\b/gi, "").trim() || "רצועה";
  } catch { return "רצועה"; }
}
function parseDuration(v: any): number {
  if (v == null) return 0;
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(+s);
  return s.split(":").reduce((a, p) => a * 60 + (+p || 0), 0);
}
function abs(href: string, base: string) {
  try { return new URL(decode(href), base).toString(); } catch { return ""; }
}

async function fetchText(url: string): Promise<{ text: string; type: string; final: string }> {
  const r = await safeFetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xml,application/rss+xml,*/*" }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`האתר החזיר שגיאה ${r.status}`);
  return { text: await r.text(), type: r.headers.get("content-type") || "", final: r.url || url };
}

async function headSize(url: string): Promise<number> {
  try {
    const r = await safeFetch(url, { method: "HEAD", headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10000) });
    return Number(r.headers.get("content-length") || 0);
  } catch { return 0; }
}

/** The show's own artwork in a feed: <itunes:image href>, else <image><url>. Only an http(s) address. */
function feedImage(ch: any): string | undefined {
  const pick = (v: any) => (Array.isArray(v) ? v[0] : v);
  const it = pick(ch?.["itunes:image"]);
  const u = String((it && typeof it === "object" ? it["@_href"] : "") || pick(ch?.image)?.url || "").trim();
  return /^https?:\/\/\S+$/i.test(u) && u.length < 1000 ? u : undefined;
}

function parseFeed(xml: string): { title: string; items: FoundItem[]; image?: string } | null {
  if (!/<(rss|feed)[\s>]/i.test(xml.slice(0, 2000))) return null;
  const p = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });
  let doc: any;
  try { doc = p.parse(xml); } catch { return null; }
  const ch = doc?.rss?.channel;
  if (!ch) return null;
  const raw = Array.isArray(ch.item) ? ch.item : ch.item ? [ch.item] : [];
  const txt = (v: any) => (typeof v === "object" ? v?.["#text"] ?? "" : v ?? "");
  const items: FoundItem[] = [];
  for (const it of raw) {
    const enc = Array.isArray(it.enclosure) ? it.enclosure[0] : it.enclosure;
    const url = enc?.["@_url"];
    if (!url) continue;
    items.push({ title: cleanTitle(String(txt(it.title))) || titleFromUrl(url), url, duration: parseDuration(txt(it["itunes:duration"])), bytes: Number(enc?.["@_length"] || 0) });
  }
  return { title: cleanTitle(String(txt(ch.title))), items, image: feedImage(ch) };
}

/** Audio links on an HTML page, each titled by the nearest heading/link text before it. */
function audioInHtml(html: string, base: string): FoundItem[] {
  const out: FoundItem[] = [];
  const seen = new Set<string>();
  const re = /(?:src|href|data-src|content)\s*=\s*["']([^"']+?\.(?:mp3|m4a|aac|ogg)(?:\?[^"']*)?)["']/gi;
  let m: RegExpExecArray | null;
  let lastEnd = 0;
  while ((m = re.exec(html))) {
    const url = abs(m[1], base);
    const key = url.split("?")[0];
    if (!url || seen.has(key)) { lastEnd = m.index; continue; }
    seen.add(key);
    const chunk = html.slice(Math.max(lastEnd, m.index - 4000), m.index);
    const heads = [...chunk.matchAll(/<(h[1-4])[^>]*>([\s\S]*?)<\/\1>/gi)].map((x) => stripTags(x[2])).filter((t) => t.length > 1);
    const links = [...chunk.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)].map((x) => stripTags(x[1])).filter((t) => t.length > 2 && !/^(להאזנה|האזנה|הורדה|download|play|listen)/i.test(t));
    const title = cleanTitle(heads.pop() || links.pop() || titleFromUrl(url));
    out.push({ title, url, duration: 0, bytes: 0 });
    lastEnd = m.index;
  }
  return out;
}

async function podbeanAudio(html: string, base: string): Promise<FoundItem[]> {
  const players = [...new Set([...html.matchAll(/https?:\/\/(?:www\.)?podbean\.com\/player-v2\/\?[^"'\s<>]+/gi)].map((x) => decode(x[0])))];
  const out: FoundItem[] = [];
  for (const p of players.slice(0, 5)) {
    try {
      const { text } = await fetchText(p);
      const mp3 = text.match(/https?:\\?\/\\?\/[^"'\s]*?mcdn\.podbean\.com[^"'\s]*?\.(?:mp3|m4a)/i)?.[0]?.replace(/\\\//g, "/");
      if (mp3) out.push({ title: "", url: mp3, duration: 0, bytes: 0 });
    } catch {}
  }
  return out;
}

function pageTitle(html: string) {
  return cleanTitle(stripTags(html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)?.[1] || html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)?.[1] || html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || ""));
}

/** Audio on one page: direct links, Podbean players, or a podcast feed it links to. */
async function audioOnPage(html: string, url: string): Promise<FoundItem[]> {
  let items = audioInHtml(html, url);
  if (!items.length) {
    const pb = await podbeanAudio(html, url);
    if (pb.length) {
      const t = pageTitle(html);
      items = pb.map((x, i) => ({ ...x, title: pb.length === 1 ? t : `${t} ${i + 1}` }));
    }
  }
  if (items.length === 1) items[0].title = pageTitle(html) || items[0].title;
  return items;
}

function nextPage(html: string, base: string, current: string): string | null {
  const rel = html.match(/<link[^>]+rel=["']next["'][^>]+href=["']([^"']+)/i)?.[1] || html.match(/<a[^>]+class=["'][^"']*next[^"']*["'][^>]+href=["']([^"']+)/i)?.[1];
  if (rel) return abs(rel, base);
  const m = current.match(/\/page\/(\d+)\/?/);
  const n = m ? +m[1] + 1 : 2;
  const cand = m ? current.replace(/\/page\/\d+\/?/, `/page/${n}/`) : current.replace(/\/?(\?.*)?$/, `/page/${n}/$1`);
  return html.includes(`/page/${n}/`) ? cand : null;
}

/** Same-site article links on a listing page (story pages), used when the page itself has no audio. */
function articleLinks(html: string, base: string): string[] {
  const host = new URL(base).host;
  const body = html.replace(/<(header|footer|nav)[\s\S]*?<\/\1>/gi, " ");
  const links = [...body.matchAll(/<(?:h[1-4])[^>]*>\s*<a[^>]+href=["']([^"'#]+)["']/gi), ...body.matchAll(/<a[^>]+rel=["']bookmark["'][^>]+href=["']([^"'#]+)["']/gi), ...body.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]+rel=["']bookmark["']/gi)]
    .map((x) => abs(x[1], base))
    .filter((u) => { try { const x = new URL(u); return x.host === host && !/\/(category|tag|page|author)\//.test(x.pathname) && x.pathname.length > 2; } catch { return false; } });
  return [...new Set(links)];
}

async function mapLimit<T, R>(arr: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(arr.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, arr.length) }, async () => {
    while (i < arr.length) { const k = i++; out[k] = await fn(arr[k]); }
  }));
  return out;
}


/**
 * Links we know a better address for:
 * - an Omny playlist page → its RSS feed
 */
export function betterLink(url: string): string {
  try {
    const u = new URL(url);
    if (/(^|\.)omnycontent\.com$/.test(u.hostname) && /^\/d\/playlist\/[^/]+\/[^/]+\/[^/]+\/?$/.test(u.pathname)) {
      return `https://www.omnycontent.com${u.pathname.replace(/\/$/, "")}/podcast.rss`;
    }
  } catch {}
  return url;
}

/** Sites whose audio plays in a JavaScript player we can't read: their public podcast feeds. */
const SITE_FEEDS: Record<string, string[]> = {
  "adamtsair.co.il": ["https://feed.podbean.com/adamtsair/feed.xml", "https://feed.podbean.com/adamtsair-story/feed.xml"],
};
/** Podbean players on a page whose audio we couldn't read: the podcast's own Podbean feed, from links on the page. */
function podbeanFeeds(html: string, url: string): string[] {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const known = SITE_FEEDS[host] || [];
  const subs = [...html.matchAll(/https?:\/\/([a-z0-9-]+)\.podbean\.com/gi)].map((x) => x[1].toLowerCase()).filter((x) => !["www", "mcdn", "pbcdn1", "feed", "imglogo", "deow9bq0xqvbj"].includes(x));
  return [...new Set([...known, ...subs.map((x) => `https://feed.podbean.com/${x}/feed.xml`)])];
}

type Dir = { name: string; feed: string };
/** Looks a podcast up in Apple's public podcast directory (free, no key) and returns its RSS feed. */
async function findFeed(name: string): Promise<Dir | null> {
  const clean = name.replace(/\s*\|\s*Podcast on Spotify.*$/i, "").replace(/\s+[-–|]\s+.*$/, "").trim();
  for (const country of ["IL", "US"]) {
    try {
      const r = await fetch(`https://itunes.apple.com/search?media=podcast&entity=podcast&limit=8&country=${country}&term=${encodeURIComponent(clean)}`, { signal: AbortSignal.timeout(10_000) });
      if (!r.ok) continue;
      const d: any = await r.json();
      const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const hits = (d.results || []).filter((x: any) => x.feedUrl);
      const best = hits.find((x: any) => norm(x.collectionName) === norm(clean)) || hits.find((x: any) => norm(x.collectionName).includes(norm(clean)) || norm(clean).includes(norm(x.collectionName)));
      if (best) return { name: best.collectionName, feed: best.feedUrl };
    } catch {}
  }
  return null;
}

/** An episode by its name, in Apple's podcast directory: the feed of the podcast it belongs to. */
async function findEpisode(name: string): Promise<Dir | null> {
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  for (const country of ["IL", "US"]) {
    try {
      const r = await fetch(`https://itunes.apple.com/search?media=podcast&entity=podcastEpisode&limit=10&country=${country}&term=${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(10_000) });
      if (!r.ok) continue;
      const d: any = await r.json();
      const hit = (d.results || []).find((x: any) => x.feedUrl && (norm(x.trackName || "") === norm(name) || norm(x.trackName || "").includes(norm(name))));
      if (hit) return { name: hit.collectionName, feed: hit.feedUrl };
    } catch {}
  }
  return null;
}

/** Spotify / Apple Podcasts links → the podcast's own public RSS feed (Spotify audio itself is DRM-protected). */
async function viaDirectory(url: string): Promise<{ feed: string; name: string; episode?: string } | { error: string } | null> {
  const sp = url.match(/open\.spotify\.com\/(?:intl-\w+\/)?(show|episode|track|album|playlist|artist)\//);
  if (sp) {
    if (sp[1] !== "show" && sp[1] !== "episode") return { error: "שירים, אלבומים ופלייליסטים מ-Spotify מוגנים בהגנת העתקה, ולכן אי אפשר להוריד אותם. אפשר להעלות קבצי מוזיקה שיש לכם בעזרת \"קבצים מהמכשיר\"." };
    try {
      const o: any = await (await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, { signal: AbortSignal.timeout(10_000) })).json();
      let show = String(o.title || "");
      let episode: string | undefined;
      if (sp[1] === "episode") {
        episode = show;
        // the episode page names its show in the page title: "<episode> - <show> | Podcast on Spotify"
        try { const t = (await fetchText(url)).text.match(/<title>([^<]+)<\/title>/i)?.[1] || ""; const m = t.split(/\s+[-–|]\s+/); if (m.length > 1 && !/^(spotify|web player|podcast on spotify)$/i.test(m[1].trim())) show = m[1]; } catch {}
      }
      // the show's name; else (an episode) the episode's own name in Apple's directory, which also names its show
      const f = (show && show !== episode && (await findFeed(show))) || (episode && (await findEpisode(episode))) || (show && (await findFeed(show)));
      if (f) return { feed: f.feed, name: f.name, episode };
      return { error: `לא מצאתי פיד ציבורי לפודקאסט "${show || "הזה"}". כנראה שהוא בלעדי ל-Spotify, ותוכן כזה מוגן בהגנת העתקה.` };
    } catch { return { error: "לא הצלחתי לקרוא את הקישור מ-Spotify. נסו להדביק קישור לעמוד של הפודקאסט עצמו." }; }
  }
  const ap = url.match(/podcasts\.apple\.com\/.*\/id(\d+)/);
  if (ap) {
    try {
      const d: any = await (await fetch(`https://itunes.apple.com/lookup?id=${ap[1]}`, { signal: AbortSignal.timeout(10_000) })).json();
      const r = (d.results || [])[0];
      const ep = url.match(/[?&]i=(\d+)/);
      let episode: string | undefined;
      if (ep) {
        // an episode link: find the episode's name, so only that episode is taken from the feed
        try {
          const e: any = await (await fetch(`https://itunes.apple.com/lookup?id=${ap[1]}&entity=podcastEpisode&limit=300`, { signal: AbortSignal.timeout(10_000) })).json();
          episode = (e.results || []).find((x: any) => String(x.trackId) === ep[1])?.trackName;
        } catch {}
      }
      if (r?.feedUrl) return { feed: r.feedUrl, name: r.collectionName, episode };
    } catch {}
    return { error: "לא מצאתי את הפיד של הפודקאסט הזה ב-Apple Podcasts." };
  }
  return null;
}

/**
 * A link can end with "#only=word" (or "#only=a|b") to keep just the tracks whose name has that word:
 * one page with stories for every age becomes a card per age group.
 */
export async function resolveSource(input: string): Promise<Resolved> {
  const { isBlockedUrl, isBlockedName, isBlockedTrack, BlockedError } = await import("./blocked");
  if (isBlockedUrl(input)) throw new BlockedError();
  const r = await resolveOnly(input);
  if (r.kind !== "online") return r;
  // a podcast or page that is blocked content as a whole, or blocked tracks inside another one
  if (isBlockedName(r.label)) throw new BlockedError();
  const items = r.items.filter((x) => !isBlockedUrl(x.url) && !isBlockedTrack(x.title));
  if (r.items.length && !items.length) throw new BlockedError();
  return items.length === r.items.length ? r : { ...r, items, note: r.note };
}

async function resolveOnly(input: string): Promise<Resolved> {
  const m = input.match(/#only=([^#]+)$/);
  if (!m) return resolveAll(input);
  const words = decodeURIComponent(m[1]).split("|").map((w) => norm(w)).filter(Boolean);
  const r = await resolveAll(input.slice(0, m.index));
  if (r.kind !== "online") return r;
  const items = r.items.filter((x) => words.some((w) => norm(x.title).includes(w)));
  return { ...r, items, note: items.length ? r.note : `לא נמצאו רצועות עם "${words.join(" / ")}" בעמוד הזה.` };
}
const norm = (x: string) => String(x || "").replace(/[\u0591-\u05C7]/g, "").toLowerCase().replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();

async function resolveAll(input: string): Promise<Resolved> {
  const url = betterLink(input.trim());
  if (url !== input.trim() && url.includes("#only=")) return resolveOnly(url);
  if (isYouTube(url)) {
    const label = /list=RD/.test(url) ? "מיקס רדיו ביוטיוב" : /list=/.test(url) ? "פלייליסט ביוטיוב" : /\/(@|channel\/|c\/|user\/)/.test(url) ? "ערוץ יוטיוב" : "סרטון יוטיוב";
    return { kind: "youtube", label };
  }
  const dir = await viaDirectory(url);
  if (dir && "error" in dir) return { kind: "online", label: "Spotify", items: [], note: dir.error };
  if (dir) {
    const feed = parseFeed((await fetchText(dir.feed)).text);
    let items = feed?.items || [];
    if (dir.episode) {
      // an episode link: keep just that episode when we can find it in the feed
      const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const one = items.filter((x) => norm(x.title) === norm(dir.episode!) || norm(x.title).includes(norm(dir.episode!)));
      if (one.length) items = one.slice(0, 1);
    }
    return { kind: "online", label: `פודקאסט: ${feed?.title || dir.name}`, items, note: items.length ? undefined : "הפיד של הפודקאסט ריק.", image: feed?.image };
  }
  if (isAudioUrl(url)) {
    return { kind: "online", label: "קובץ שמע", items: [{ title: titleFromUrl(url), url, duration: 0, bytes: await headSize(url) }] };
  }
  const first = await fetchText(url);
  if (first.final !== url && /open\.spotify\.com|podcasts\.apple\.com/.test(first.final)) return resolveAll(first.final);
  const feed = parseFeed(first.text);
  if (feed) return { kind: "online", label: feed.title ? `פודקאסט: ${feed.title}` : "פודקאסט", items: feed.items, image: feed.image };

  // HTML page: collect audio across pagination; if none, follow story links on the page(s)
  let items: FoundItem[] = [];
  let image: string | undefined; // the show's artwork, when the audio came from its feed
  let pages = [first];
  let html = first.text, cur = first.final;
  for (let p = 0; p < 9; p++) {
    const nx = nextPage(html, cur, cur);
    if (!nx || pages.some((x) => x.final === nx)) break;
    try { const pg = await fetchText(nx); pages.push(pg); html = pg.text; cur = pg.final; } catch { break; }
  }
  for (const pg of pages) items.push(...(await audioOnPage(pg.text, pg.final)));

  if (!items.length) {
    const rss = first.text.match(/<link[^>]+type=["']application\/rss\+xml["'][^>]+href=["']([^"']+)/i)?.[1];
    if (rss) {
      try { const f = parseFeed((await fetchText(abs(rss, first.final))).text); if (f?.items.length) { items = f.items; image = f.image; } } catch {}
    }
  }
  if (!items.length) {
    const feeds = podbeanFeeds(first.text, first.final);
    if (feeds.length && /podbean\.com\/player/i.test(first.text) || SITE_FEEDS[new URL(first.final).hostname.replace(/^www\./, "")]) {
      const all: FoundItem[] = [];
      for (const f of feeds.slice(0, 3)) { try { const pf = parseFeed((await fetchText(f)).text); all.push(...(pf?.items || [])); image ??= pf?.image; } catch {} }
      // a page about one story: just that episode, when its name is in a feed
      const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
      const t = norm(pageTitle(first.text).split(/\s+[-–|]\s+/)[0] || "");
      const one = t.length > 3 ? all.filter((x) => { const n = norm(x.title.split("|")[0]); return n && (n === t || t.includes(n) || n.includes(t)); }) : [];
      items = one.length ? one : all;
    }
  }
  if (!items.length) {
    const links = [...new Set(pages.flatMap((pg) => articleLinks(pg.text, pg.final)))].slice(0, 60);
    const found = await mapLimit(links, 6, async (l) => { try { const pg = await fetchText(l); return await audioOnPage(pg.text, pg.final); } catch { return []; } });
    items = found.flat();
  }
  // dedupe by audio URL, then fill in missing sizes
  const seen = new Set<string>();
  items = items.filter((x) => { const k = x.url.split("?")[0]; if (seen.has(k)) return false; seen.add(k); return true; });
  await mapLimit(items.filter((x) => !x.bytes && !x.duration).slice(0, 80), 8, async (x) => { x.bytes = await headSize(x.url); });
  const label = pageTitle(first.text) || new URL(url).host;
  if (!items.length) return { kind: "online", label, items, note: "לא מצאתי קבצי שמע בעמוד הזה. נסו קישור לעמוד של פרק/סיפור, לפיד ה-RSS של הפודקאסט, או לקובץ עצמו." };
  return { kind: "online", label, items, image };
}

/** Rough seconds for planning when a duration is unknown (assumes ~128 kbps). */
export function estSeconds(x: { duration: number; bytes: number }) {
  return x.duration || (x.bytes ? Math.round(x.bytes / 16000) : 300);
}
