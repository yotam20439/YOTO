import { PNG } from "pngjs";
import { GRIDS } from "./icon-grids";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FONT_URLS = [
  process.env.COVER_FONT_URL || "",
  "https://raw.githubusercontent.com/KanielDatz/yoto-mcp-skill/main/art/fonts/Rubik_800ExtraBold.ttf",
  "https://raw.githubusercontent.com/yotam20439/YOTO/main/art/fonts/Rubik_800ExtraBold.ttf",
].filter(Boolean);
let fontReady: Promise<string> | null = null;
/** Rubik ExtraBold (SIL OFL), fetched once per instance and cached in /tmp. */
function fontFile(): Promise<string> {
  const f = join(tmpdir(), "yoto-studio-rubik-800.ttf");
  if (existsSync(f)) return Promise.resolve(f);
  fontReady ??= (async () => {
    for (const u of FONT_URLS) {
      try {
        const r = await fetch(u, { signal: AbortSignal.timeout(15000) });
        if (r.ok) { writeFileSync(f, Buffer.from(await r.arrayBuffer())); return f; }
      } catch {}
    }
    fontReady = null;
    throw new Error("cover font unavailable");
  })();
  return fontReady;
}

export const PALETTE: Record<string, [number, number, number] | null> = {
  ".": null, k: [24, 20, 37], w: [255, 255, 255], g: [110, 200, 70], G: [50, 130, 50],
  y: [250, 220, 60], Y: [200, 160, 30], b: [150, 95, 50], B: [90, 55, 30],
  c: [90, 190, 240], C: [40, 110, 200], r: [230, 60, 60], R: [160, 30, 40], p: [250, 150, 170],
  o: [250, 150, 50], O: [200, 100, 30], s: [170, 175, 185], S: [100, 105, 120],
  t: [225, 195, 140], m: [250, 205, 165], v: [150, 90, 200], n: [40, 50, 110],
};
export const ICON_NAMES = Object.keys(GRIDS);

// Keyword → icon (Hebrew and English). Hebrew is matched per word, allowing the one-letter
// prefixes ה/ו/ב/ל/מ/ש/כ and plural/suffix endings for words of 3+ letters. First match wins.
const KEYWORDS: [string, string][] = [
  ["קיפוד hedgehog", "hedgehog"], ["פיל פילה פילפילון elephant", "elephant"], ["צפרדע frog", "frog"], ["פרפר פרפרון butterfly", "butterfly"],
  ["זבוב fly", "fly"], ["דב דוב דובי דובים bear teddy", "bear"], ["תיש עז עזים goat", "goat"], ["עכביש spider", "spider"],
  ["תרנגול תרנגולת אפרוח rooster chicken chick", "rooster"], ["סוס סוסה סוסים horse pony", "horse"], ["פרה פרות cow", "cow"],
  ["חיפושית ladybug beetle", "ladybug"], ["חתול חתולה חתלתול חתולים cat kitten", "cat"], ["ארנב ארנבת שפן שפנפנית באני bunny rabbit", "rabbit"],
  ["ברווז ברווזה ברווזים duck", "duck"], ["דג דגים דגיגון fish shark כריש", "fish"], ["אייל איילות צבי deer", "deer"], ["נמלה נמלים ant", "ant"],
  ["זברה zebra", "zebra"], ["כלב כלבה כלבי כלבלב dog puppy", "dog"], ["כבש כבשה sheep lamb", "sheep"], ["שועל fox", "fox"],
  ["אריה נמר lion tiger", "cat"], ["דרקון דינוזאור dragon dino", "dragon"], ["ציפור ציפורים ציפורה יונה דרור bird", "bird"],
  ["תיבה ark", "ark"], ["נסיכה נסיך princess prince", "queen"], ["מלכה queen", "queen"], ["מלך כתר king crown", "crown"],
  ["ירח לבנה ירנה moon", "moon"], ["כוכב כוכבים star stars", "star"], ["ענן עננים גשם מלקוש cloud rain", "cloud"], ["רוח wind", "wind"],
  ["קשת rainbow", "rainbow"], ["שמש sun sunny", "sun"], ["בוקר morning", "sun"], ["לילה ליל night", "moon"], ["שינה ערש נומי שקט sleep lullaby", "pillow"],
  ["חלום dream", "cloud"], ["לב אהבה תודה אמא love heart mom", "heart"], ["אבא dad father", "father"],
  ["עץ עצים יער סתיו tree forest autumn", "tree"], ["פרח פרחים רקפת כלנית flower", "flower"], ["בית house home", "house"],
  ["ים חוף שונית קיץ beach sea ocean summer", "beach"], ["סירה ספינה דוגית boat ship", "boat"], ["אוטובוס רכבת מכונית תחבורה bus train car", "bus"],
  ["דרך שביל הר road path mountain", "road"], ["גלידה icecream", "icecream"], ["עוגה הולדת cake birthday", "cake"],
  ["עוגיה עוגיות cookie cookies", "cookies"], ["ריבה ריבות jam", "jam"], ["פנקייק pancake pancakes", "pancakes"], ["ביצה ביצת מחבת egg", "pan"], ["בצל בצלים onion", "onion"],
  ["שעועית bean", "bean"], ["בובה בובתי doll", "doll"], ["בלון בלונים מסיבה balloon party", "balloon"], ["ריקוד ריקודים לרקוד dance disco", "disco"],
  ["גיטרה בלדה guitar", "guitar"], ["תוף תופים תזמורת drum orchestra", "drum"], ["רדיו פודקאסט radio podcast", "radio"],
  ["שבת נר נרות חנוכה shabbat candle", "candles"], ["גן ילקוט school kindergarten", "backpack"], ["מקצוע מקצועות עבודה tool job", "toolbox"],
  ["נעל נעליים סנדלר shoe", "shoe"], ["אוצר תיבה treasure chest", "chest"], ["קרקס circus", "circus"], ["תאומה תאום twin", "twins"],
  ["צדף צדפים shell", "shell"], ["מדליה פרס prize medal", "medals"], ["פופיק בטן belly", "belly"], ["משעמם פיהוק boring", "yawn"],
  ["ידיים יד hand hands", "hands"], ["שיר שירים מחרוזת ספיישל song songs music medley", "notes"],
];
const PREFIXES = "הובלמשכ";
function variants(t: string): string[] {
  const v = [t];
  if (t.length > 2 && PREFIXES.includes(t[0])) v.push(t.slice(1));
  if (t.length > 3 && PREFIXES.includes(t[0]) && PREFIXES.includes(t[1])) v.push(t.slice(2));
  return v;
}
function matches(title: string, words: string): boolean {
  const tokens = title.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  for (const w of words.split(" ")) {
    if (/^[a-z]/.test(w)) { if (tokens.some((t) => t === w || t === w + "s" || t === w + "es")) return true; continue; }
    for (const t of tokens) for (const b of variants(t)) {
      if (b === w) return true;
      if (w.length >= 3 && b.startsWith(w) && b.length <= w.length + 3) return true;
    }
  }
  return false;
}

const THEMES: Record<string, { bands: string[]; fallback: string[]; title: string; stroke: string; sub: string }> = {
  night: { bands: ["#1d2350", "#2b3170", "#46408a", "#5a4a9a", "#6a5aa8"], fallback: ["moon", "star", "cloud", "pillow", "heart", "notes"], title: "#ffe14a", stroke: "#a07010", sub: "#e8e0ff" },
  morning: { bands: ["#ffe08a", "#ffd070", "#ffc060", "#ffb0a0", "#f8a0c0"], fallback: ["sun", "notes", "balloon", "star", "guitar", "drum"], title: "#ffffff", stroke: "#a05010", sub: "#5a3a10" },
  nature: { bands: ["#8fd8f8", "#a8e2f8", "#c8ecf0", "#a8dc8a", "#78c060"], fallback: ["tree", "flower", "bird", "butterfly", "sun", "cloud"], title: "#ffe14a", stroke: "#a07010", sub: "#1d3a5a" },
  stories: { bands: ["#2b2350", "#3b3170", "#56408a", "#7a5aa0", "#c483a8"], fallback: ["star", "moon", "chest", "heart", "crown", "cloud"], title: "#ffe14a", stroke: "#c89c1e", sub: "#e8e0ff" },
};

export function pickTheme(text: string): keyof typeof THEMES {
  if (/לילה|שינה|ערש|שקט|רגוע|night|sleep|lullaby|bedtime/i.test(text)) return "night";
  if (/בוקר|ריקוד|מסיב|morning|dance|party/i.test(text)) return "morning";
  if (/חיות|חי |animal|טבע|nature/i.test(text)) return "nature";
  return "stories";
}

export function chooseIcons(titles: string[], context: string): string[] {
  const theme = THEMES[pickTheme(context)];
  return titles.map((t, i) => {
    for (const [words, icon] of KEYWORDS) if (matches(t, words)) return icon;
    return theme.fallback[i % theme.fallback.length];
  });
}

export function iconPng(name: string): Buffer {
  const grid = GRIDS[name] || GRIDS.star;
  const png = new PNG({ width: 16, height: 16 });
  grid.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = PALETTE[ch] ?? null;
    const i = (y * 16 + x) * 4;
    if (c) { png.data[i] = c[0]; png.data[i + 1] = c[1]; png.data[i + 2] = c[2]; png.data[i + 3] = 255; }
  }));
  return PNG.sync.write(png);
}

function gridRects(name: string, x0: number, y0: number, px: number): string {
  const grid = GRIDS[name] || GRIDS.star;
  let s = "";
  grid.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = PALETTE[ch];
    if (c) s += `<rect x="${x0 + x * px}" y="${y0 + y * px}" width="${px}" height="${px}" fill="rgb(${c.join(",")})"/>`;
  }));
  return s;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrapTitle(title: string): string[] {
  const words = title.trim().split(/\s+/);
  if (title.length <= 11 || words.length === 1) return [title];
  let best = [title], bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d < bestDiff) { bestDiff = d; best = [a, b]; }
  }
  return best;
}

/** 638x1011 cover: title, optional subtitle, and a 3x3 grid of the card's icons. */
export async function coverPng(title: string, subtitle: string, icons: string[], context = ""): Promise<Buffer> {
  const th = THEMES[pickTheme(context + " " + title)];
  const W = 160, H = 253;
  let bg = "";
  for (let y = 0; y < H; y += 8) bg += `<rect x="0" y="${y}" width="${W}" height="8" fill="${th.bands[Math.min(4, Math.floor((y / H) * 5))]}"/>`;
  const lines = wrapTitle(title);
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.max(12, Math.min(26, Math.floor(150 / Math.max(5, longest * 0.62))));
  let text = "";
  lines.forEach((l, i) => {
    const y = 38 + i * (size + 6);
    text += `<text x="81" y="${y + 2}" font-size="${size}" fill="#1d1425" stroke="#1d1425" stroke-width="3">${esc(l)}</text>`;
    text += `<text x="80" y="${y}" font-size="${size}" fill="${th.title}" stroke="${th.stroke}" stroke-width="0.5">${esc(l)}</text>`;
  });
  const subY = 38 + lines.length * (size + 6) - 2;
  if (subtitle) text += `<text x="80" y="${subY}" font-size="8" fill="${th.sub}">${esc(subtitle.slice(0, 40))}</text>`;
  const uniq = [...new Set(icons)];
  const pick = (uniq.length >= 9 ? uniq : [...uniq, ...th.fallback.filter((f) => !uniq.includes(f))]).slice(0, 9);
  const top = Math.max(subY + 10, 92);
  const cell = Math.min(50, Math.floor((H - top - 4) / 3));
  const px = Math.floor((cell - 4) / 16);
  let art = "";
  pick.forEach((n, i) => {
    const x = 8 + (i % 3) * 50 + Math.floor((48 - 16 * px) / 2);
    const y = top + Math.floor(i / 3) * cell;
    art += gridRects(n, x, y, px);
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="638" height="1011" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${bg}${art}
<g font-family="Rubik" font-weight="800" text-anchor="middle" direction="rtl">${text}</g></svg>`;
  const { Resvg } = await import("@resvg/resvg-js");
  const r = new Resvg(svg, { font: { fontFiles: [await fontFile()], loadSystemFonts: false, defaultFontFamily: "Rubik" } });
  return r.render().asPng();
}
