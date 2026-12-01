import { q } from "./db";
import { accessToken, API_SERVER } from "./yoto";
import { conceptsOf, themeConcepts } from "./concepts";

export type YIcon = { id: string; title: string; tags: string[]; url: string; words: string[] };
const REFRESH_MS = 7 * 24 * 3600 * 1000;
let mem: { at: number; list: YIcon[] } | null = null;

function wordsOf(title: string, tags: string[]) {
  const w = new Set<string>();
  for (const s of [title, ...tags]) for (const t of s.toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 1)) {
    w.add(t); if (t.length > 3 && t.endsWith("s")) w.add(t.slice(0, -1));
  }
  return [...w];
}

/** Yoto's official public icon library (cached in the DB, refreshed weekly using any connected user's login). */
export async function publicIcons(userId?: string): Promise<YIcon[]> {
  if (mem && Date.now() - mem.at < 3600_000) return mem.list;
  const rows = await q("select media_id, title, tags, url, fetched from yoto_icons");
  const fresh = rows.length > 50 && Date.now() - Number(rows[0].fetched) < REFRESH_MS;
  if (!fresh && userId) {
    try {
      const token = await accessToken(userId);
      const r = await fetch(`${API_SERVER}/media/displayIcons/user/yoto`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
      if (r.ok) {
        const d: any = await r.json();
        const list = (d.displayIcons || []).filter((x: any) => x.mediaId);
        if (list.length) {
          const now = Date.now();
          await q("delete from yoto_icons");
          for (let i = 0; i < list.length; i += 200) {
            const chunk = list.slice(i, i + 200);
            const vals: any[] = [];
            const ph = chunk.map((x: any, j: number) => {
              vals.push(x.mediaId, String(x.title || ""), JSON.stringify(x.publicTags || []), String(x.url || ""), now);
              const b = j * 5;
              return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5})`;
            });
            await q(`insert into yoto_icons(media_id,title,tags,url,fetched) values ${ph.join(",")} on conflict (media_id) do nothing`, vals);
          }
          mem = { at: Date.now(), list: list.map((x: any) => ({ id: x.mediaId, title: x.title || "", tags: x.publicTags || [], url: x.url || "", words: wordsOf(x.title || "", x.publicTags || []) })) };
          return mem.list;
        }
      }
    } catch (e) { console.error("publicIcons", e); }
  }
  const list = rows.map((r) => {
    const tags = Array.isArray(r.tags) ? r.tags : JSON.parse(r.tags || "[]");
    return { id: r.media_id, title: r.title, tags, url: r.url, words: wordsOf(r.title, tags) };
  });
  if (list.length) mem = { at: Date.now(), list };
  return list;
}

function score(icon: YIcon, concepts: Map<string, number>) {
  let s = 0;
  const title = icon.title.toLowerCase();
  const titleWords = title.split(/[^a-z0-9]+/);
  for (const [c, w] of concepts) {
    if (title === c) s += w * 2.5;                  // the icon *is* this thing
    else if (titleWords.includes(c)) s += w * 2;    // its name contains it ("Teddy Bear")
    else if (icon.words.includes(c)) s += w;        // only tagged with it
  }
  return s;
}

/**
 * Picks one official icon per track. Each title is read for its meaning (Hebrew words → concepts),
 * the card's theme fills gaps, and repeats inside one card are avoided when a good alternative exists.
 */
export function chooseOfficial(titles: string[], cardContext: string, icons: YIcon[]): (YIcon | null)[] {
  if (!icons.length) return titles.map(() => null);
  const theme = new Map(themeConcepts(cardContext).map((c) => [c, 1] as [string, number]));
  const used = new Map<string, number>();
  const themePool = icons.map((ic) => ({ ic, s: score(ic, theme) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 40).map((x) => x.ic);
  let rot = 0;
  return titles.map((t) => {
    const own = conceptsOf(t);
    const ranked = icons
      .map((ic) => ({ ic, s: score(ic, own) * 3 + score(ic, theme) * 0.3 - (used.get(ic.id) || 0) * 4 }))
      .filter((x) => x.s > 1)
      .sort((a, b) => b.s - a.s);
    let pick = ranked[0]?.ic || null;
    if (!pick && themePool.length) {
      // nothing specific in the title: rotate through the card's theme so tracks still differ
      for (let k = 0; k < themePool.length && !pick; k++) {
        const cand = themePool[(rot + k) % themePool.length];
        if (!used.has(cand.id) || k === themePool.length - 1) pick = cand;
      }
      rot++;
    }
    if (pick) used.set(pick.id, (used.get(pick.id) || 0) + 1);
    return pick;
  });
}

export function searchIcons(icons: YIcon[], text: string, limit = 60): YIcon[] {
  const c = conceptsOf(text);
  if (!c.size) for (const w of text.toLowerCase().split(/\s+/).filter(Boolean)) c.set(w, 3);
  const plain = text.toLowerCase().trim();
  return icons
    .map((ic) => ({ ic, s: score(ic, c) + (plain && ic.title.toLowerCase().includes(plain) ? 2 : 0) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.ic);
}
