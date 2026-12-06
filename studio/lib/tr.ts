import EN from "./i18n-en.json";

/**
 * Hebrew → English for the site's own texts, used on screen (components/Translate) and in pushes to English users.
 * Texts with numbers or names in them match by pattern ("{0} tracks").
 */
export const HEB = /[֐-׿]/;
const norm = (s: string) => s.replace(/\s+/g, " ").trim();
const exact = new Map<string, string>();
const patterns: { re: RegExp; en: string }[] = [];
for (const [he, en] of Object.entries(EN as Record<string, string>)) {
  const k = norm(he);
  if (/\{\d\}/.test(k)) {
    const re = new RegExp("^" + k.split(/\{\d\}/).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("(.+?)") + "$");
    patterns.push({ re, en });
  } else exact.set(k, en);
}
patterns.sort((a, b) => b.re.source.length - a.re.source.length);
// buttons now show a pixel icon instead of the emoji their text started with: know the text without it too
const LEAD = /^((?:[\u{1F170}-\u{1F19A}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2194}-\u{21FF}\u{23E9}-\u{23FA}\u{25B6}\u{2705}\u{274C}])\u{FE0F}?)\s*/u;
for (const [k, en] of [...exact]) {
  const m = LEAD.exec(k);
  if (!m) continue;
  const bare = k.slice(m[0].length), bareEn = en.replace(LEAD, "");
  if (bare && !exact.has(bare)) exact.set(bare, bareEn);
}

export function tr(s: string): string {
  if (!s || !HEB.test(s)) return s;
  const lead = s.match(/^\s*/)![0], trail = s.match(/\s*$/)![0];
  const core = norm(s);
  let out = exact.get(core);
  if (out === undefined) {
    for (const p of patterns) {
      const m = core.match(p.re);
      if (m) { out = p.en.replace(/\{(\d)\}/g, (_, i) => tr(m[+i + 1] || "")); break; }
    }
  }
  return out === undefined ? s : lead + out + trail;
}

