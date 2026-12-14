import { PNG } from "pngjs";
import { safeFetch } from "./netguard";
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
export function fontFile(): Promise<string> {
  const f = join(tmpdir(), "yoto-studio-rubik-800.ttf");
  if (existsSync(f)) return Promise.resolve(f);
  fontReady ??= (async () => {
    for (const u of FONT_URLS) {
      try {
        const r = await safeFetch(u, { signal: AbortSignal.timeout(15000) });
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

type Theme = { name: string; title: string; stroke: string; sub: string; fallback: string[]; bg: (W: number, H: number) => string; swatch: string };

// deterministic "random" so a cover looks the same every time it is drawn
function rnd(seed: number) { return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
const bands = (W: number, H: number, cols: string[]) => { let s = ""; for (let y = 0; y < H; y += 8) s += `<rect x="0" y="${y}" width="${W}" height="8" fill="${cols[Math.min(cols.length - 1, Math.floor((y / H) * cols.length))]}"/>`; return s; };
const dots = (W: number, H: number, n: number, cols: string[], seed: number, size = 1) => { const r = rnd(seed); let s = ""; for (let i = 0; i < n; i++) s += `<rect x="${Math.floor(r() * W)}" y="${Math.floor(r() * H)}" width="${size}" height="${size}" fill="${cols[i % cols.length]}"/>`; return s; };

export const THEMES: Record<string, Theme> = {
  night: { name: "שמי לילה", title: "#ffe14a", stroke: "#a07010", sub: "#e8e0ff", fallback: ["moon", "star", "cloud", "pillow", "heart", "notes"], swatch: "linear-gradient(#1d2350,#6a5aa8)",
    bg: (W, H) => bands(W, H, ["#1d2350", "#2b3170", "#46408a", "#5a4a9a", "#6a5aa8"]) + dots(W, H, 70, ["#ffffff", "#ffe14a", "#c8c0ff"], 7) + dots(W, H, 8, ["#ffffff"], 3, 2) },
  stories: { name: "קסם של סיפורים", title: "#ffe14a", stroke: "#c89c1e", sub: "#e8e0ff", fallback: ["star", "moon", "chest", "heart", "crown", "cloud"], swatch: "linear-gradient(#2b2350,#c483a8)",
    bg: (W, H) => bands(W, H, ["#2b2350", "#3b3170", "#56408a", "#7a5aa0", "#c483a8"]) + dots(W, H, 40, ["#ffd6f0", "#ffe14a"], 11) },
  morning: { name: "בוקר שמח", title: "#ffffff", stroke: "#a05010", sub: "#5a3a10", fallback: ["sun", "notes", "balloon", "star", "guitar", "drum"], swatch: "linear-gradient(#ffe08a,#f8a0c0)",
    bg: (W, H) => bands(W, H, ["#ffe08a", "#ffd070", "#ffc060", "#ffb0a0", "#f8a0c0"]) + `<rect x="-10" y="-10" width="26" height="26" fill="#fff3b0"/><rect x="-6" y="-14" width="18" height="34" fill="#fff3b0"/><rect x="-14" y="-6" width="34" height="18" fill="#fff3b0"/>` },
  sky: { name: "שמיים ועננים", title: "#ffffff", stroke: "#2a6aa8", sub: "#1d3a5a", fallback: ["cloud", "balloon", "sun", "bird", "rainbow", "star"], swatch: "linear-gradient(#5ab8f0,#cdeeff)",
    bg: (W, H) => { let s = bands(W, H, ["#5ab8f0", "#78c8f4", "#98d8f8", "#b8e4fa", "#cdeeff"]); const r = rnd(5); for (let i = 0; i < 7; i++) { const x = Math.floor(r() * (W - 40)), y = 10 + Math.floor(r() * (H - 30)); s += `<rect x="${x}" y="${y + 6}" width="40" height="8" fill="#fff"/><rect x="${x + 8}" y="${y}" width="22" height="8" fill="#fff"/>`; } return s; } },
  meadow: { name: "אחו ופרחים", title: "#ffe14a", stroke: "#7a5010", sub: "#1d3a5a", fallback: ["flower", "butterfly", "tree", "ladybug", "sun", "bird"], swatch: "linear-gradient(#8fd8f8 55%,#78c060 55%)",
    bg: (W, H) => { let s = bands(W, Math.floor(H * 0.55), ["#8fd8f8", "#a8e2f8", "#c8ecf0"]); s += `<rect x="0" y="${Math.floor(H * 0.55)}" width="${W}" height="${H}" fill="#78c060"/><rect x="0" y="${Math.floor(H * 0.55)}" width="${W}" height="6" fill="#a8dc8a"/>`; s += dots(W, H, 0, [], 1); const r = rnd(9); for (let i = 0; i < 30; i++) { const x = Math.floor(r() * W), y = Math.floor(H * 0.58 + r() * H * 0.4); s += `<rect x="${x}" y="${y}" width="2" height="2" fill="${["#ff6b8a", "#ffe14a", "#ffffff", "#c58aff"][i % 4]}"/>`; } return s; } },
  sea: { name: "ים וגלים", title: "#ffffff", stroke: "#0b4a7a", sub: "#e0f6ff", fallback: ["fish", "boat", "shell", "fish3", "beach", "sun"], swatch: "linear-gradient(#2ec0e8,#0b4a7a)",
    bg: (W, H) => { let s = bands(W, H, ["#7ad8f8", "#2ec0e8", "#1898c8", "#0b74a8", "#0b4a7a"]); for (let y = 40; y < H; y += 26) for (let x = (y / 26) % 2 ? 0 : 8; x < W; x += 16) s += `<rect x="${x}" y="${y}" width="8" height="2" fill="#bdf0ff" opacity=".7"/>`; return s; } },
  space: { name: "חלל", title: "#7cf7ff", stroke: "#2a1a6a", sub: "#e8e0ff", fallback: ["star", "moon", "sun", "balloon", "disco", "cloud"], swatch: "radial-gradient(circle at 70% 20%,#ff8ad8 0 12%,#140c30 13%)",
    bg: (W, H) => `<rect width="${W}" height="${H}" fill="#140c30"/>` + dots(W, H, 90, ["#ffffff", "#9ad8ff", "#ffd6f0"], 13) + `<rect x="-8" y="-8" width="22" height="22" fill="#ff8ad8"/><rect x="-10" y="2" width="30" height="3" fill="#ffd36a"/><rect x="150" y="246" width="12" height="12" fill="#6ad8a0"/>` },
  candy: { name: "פסי ממתקים", title: "#ffffff", stroke: "#b0306a", sub: "#5a1a3a", fallback: ["icecream", "cake", "cookies", "balloon", "heart", "jam"], swatch: "repeating-linear-gradient(45deg,#ffb0d0 0 10px,#fff0f6 10px 20px)",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#fff0f6"/>`; for (let x = -H; x < W; x += 20) s += `<polygon points="${x},0 ${x + 10},0 ${x + 10 + H},${H} ${x + H},${H}" fill="#ffb0d0"/>`; return s; } },
  confetti: { name: "מסיבה", title: "#ff5c8a", stroke: "#2b2140", sub: "#2b2140", fallback: ["balloon", "cake", "disco", "notes", "star", "medals"], swatch: "radial-gradient(#ffd23f 15%,transparent 16%) 0 0/10px 10px,#fff6e4",
    bg: (W, H) => `<rect width="${W}" height="${H}" fill="#fff6e4"/>` + dots(W, H, 140, ["#ff5c8a", "#ffd23f", "#4cc9f0", "#3ddc97", "#9b5de5"], 21, 3) },
  forest: { name: "יער", title: "#ffe14a", stroke: "#3a2a0a", sub: "#e8f6d0", fallback: ["tree", "fox", "deer", "hedgehog", "bird", "bear"], swatch: "linear-gradient(#a8d8a0,#1f5a32)",
    bg: (W, H) => { let s = bands(W, H, ["#cde8c0", "#a8d8a0", "#5a9a5a", "#2f7a42", "#1f5a32"]); const r = rnd(17); for (let i = 0; i < 9; i++) { const x = Math.floor(r() * W) - 8, y = Math.floor(H * 0.45 + r() * H * 0.5); s += `<polygon points="${x + 10},${y - 26} ${x + 22},${y} ${x - 2},${y}" fill="#174a2a"/><rect x="${x + 8}" y="${y}" width="4" height="6" fill="#5a3a1a"/>`; } return s; } },
  rainbow: { name: "קשת", title: "#ffffff", stroke: "#2b2140", sub: "#2b2140", fallback: ["rainbow", "cloud", "sun", "heart", "star", "balloon"], swatch: "linear-gradient(#ff6b6b,#ffb84a,#ffe14a,#6ad87a,#4aa8ff,#9b6bff)",
    bg: (W, H) => bands(W, H, ["#ff6b6b", "#ff9a4a", "#ffd23f", "#6ad87a", "#4aa8ff", "#9b6bff"]) },
  sunset: { name: "שקיעה", title: "#fff3b0", stroke: "#6a1a3a", sub: "#fff0e0", fallback: ["sun", "boat", "bird", "heart", "star", "beach"], swatch: "linear-gradient(#ff9a5a,#6a2a7a)",
    bg: (W, H) => bands(W, H, ["#ffd36a", "#ffad5a", "#ff7a6a", "#d0507a", "#8a3a8a", "#4a2a6a"]) + `<rect x="50" y="150" width="60" height="30" fill="#ffe08a" opacity=".85"/><rect x="40" y="158" width="80" height="16" fill="#ffe08a" opacity=".85"/>` },
  // added 10 Dec 2026
  winter: { name: "חורף ושלג", title: "#ffffff", stroke: "#2a5a8a", sub: "#1d3a5a", fallback: ["cloud", "house", "star", "pillow", "moon", "candles"], swatch: "radial-gradient(#fff 18%,transparent 20%) 0 0/9px 9px,linear-gradient(#8fc8f0,#e8f6ff)",
    bg: (W, H) => bands(W, H, ["#6aa8e0", "#8fc0ec", "#a8d0f0", "#c4e0f6", "#ddeefa"]) + dots(W, H, 60, ["#ffffff"], 31, 2) + dots(W, H, 40, ["#ffffff", "#e0f0ff"], 37)
      + `<rect x="0" y="${H - 22}" width="${W}" height="22" fill="#ffffff"/><rect x="0" y="${H - 24}" width="${W}" height="2" fill="#e0f0ff"/>` },
  hanukkah: { name: "חנוכה", title: "#ffd23f", stroke: "#6a4a00", sub: "#dfe8ff", fallback: ["candles", "star", "pancakes", "crown", "heart", "notes"], swatch: "radial-gradient(#ffd23f 14%,transparent 16%) 0 0/10px 10px,linear-gradient(#12235a,#2a4aa0)",
    bg: (W, H) => { let s = bands(W, H, ["#0f1d4a", "#152a64", "#1c3878", "#24448e", "#2c50a0"]) + dots(W, H, 55, ["#ffd23f", "#ffe98a", "#ffffff"], 41); for (let i = 0; i < 9; i++) { const x = 14 + i * 16, h = i === 4 ? 26 : 20; s += `<rect x="${x}" y="${H - 8 - h}" width="5" height="${h}" fill="#e8f0ff"/><rect x="${x + 1}" y="${H - 14 - h}" width="3" height="5" fill="#ffb02e"/><rect x="${x + 2}" y="${H - 16 - h}" width="1" height="2" fill="#ffe14a"/>`; } return s + `<rect x="8" y="${H - 8}" width="${W - 16}" height="4" fill="#d8a520"/>`; } },
  safari: { name: "ספארי", title: "#ffffff", stroke: "#7a4a10", sub: "#5a3a10", fallback: ["elephant", "zebra", "sun", "tree", "bird", "goat"], swatch: "linear-gradient(#ffc860 55%,#e8c27a 55%)",
    bg: (W, H) => { const g = Math.floor(H * 0.62); let s = bands(W, g, ["#ffe08a", "#ffcf6a", "#ffb85a", "#ff9e5a"]) + `<rect x="${W - 46}" y="24" width="26" height="26" fill="#fff3b0" opacity=".9"/><rect x="0" y="${g}" width="${W}" height="${H - g}" fill="#e8c27a"/>` + dots(W, H - g, 50, ["#d4a95a", "#f2d494"], 43, 2).replace(/y="(\d+)"/g, (_m, y) => `y="${Number(y) + g}"`);
      for (const [x, w] of [[14, 40], [104, 46]] as const) s += `<rect x="${x + w / 2 - 2}" y="${g - 26}" width="4" height="30" fill="#6a4020"/><rect x="${x}" y="${g - 32}" width="${w}" height="7" fill="#4a7a2a"/><rect x="${x + 5}" y="${g - 36}" width="${w - 10}" height="5" fill="#5a8a32"/>`; return s; } },
  farm: { name: "חווה", title: "#ffe14a", stroke: "#6a3a10", sub: "#1d3a5a", fallback: ["barn", "cow", "sheep", "rooster", "horse", "duck"], swatch: "linear-gradient(#9ad8f8 50%,#6ab84a 50%)",
    bg: (W, H) => { const g = Math.floor(H * 0.58); let s = bands(W, g, ["#8fd0f8", "#a8dcf8", "#c4e8f6"]) + `<rect x="0" y="${g}" width="${W}" height="${H - g}" fill="#6ab84a"/>` + dots(W, H - g, 40, ["#8ad06a", "#4e9a36"], 47, 2).replace(/y="(\d+)"/g, (_m, y) => `y="${Number(y) + g}"`);
      s += `<rect x="0" y="${g - 10}" width="${W}" height="3" fill="#a0603a"/><rect x="0" y="${g - 4}" width="${W}" height="3" fill="#a0603a"/>`; for (let x = 4; x < W; x += 18) s += `<rect x="${x}" y="${g - 14}" width="4" height="16" fill="#c07a4a"/>`; return s; } },
  dinos: { name: "דינוזאורים", title: "#ffffff", stroke: "#3a2a0a", sub: "#2a1a0a", fallback: ["dragon", "tree", "sun", "cloud", "frog", "star"], swatch: "linear-gradient(#ffb070,#7ab05a)",
    bg: (W, H) => { let s = bands(W, H, ["#ffd08a", "#ffb070", "#e8a060", "#9ac070", "#7ab05a", "#5a9a42"]); s += `<polygon points="${W - 52},${H} ${W - 26},${H - 40} ${W - 18},${H - 40} ${W + 8},${H}" fill="#6a4a3a"/><rect x="${W - 26}" y="${H - 43}" width="8" height="4" fill="#ff5a2a"/><rect x="${W - 24}" y="${H - 48}" width="4" height="5" fill="#ffb02e"/>`;
      const r = rnd(53); for (let i = 0; i < 5; i++) { const x = Math.floor(r() * (W - 70)); s += `<rect x="${x + 4}" y="${H - 30}" width="3" height="18" fill="#5a3a20"/><rect x="${x}" y="${H - 34}" width="11" height="5" fill="#2f7a32"/><rect x="${x - 3}" y="${H - 30}" width="6" height="3" fill="#2f7a32"/><rect x="${x + 8}" y="${H - 30}" width="6" height="3" fill="#2f7a32"/>`; } return s; } },
  city: { name: "עיר בלילה", title: "#ffe14a", stroke: "#6a4a00", sub: "#e8e0ff", fallback: ["house", "moon", "star", "bus", "road", "streetcat"], swatch: "linear-gradient(#141c40 60%,#2a2a50 60%)",
    bg: (W, H) => { let s = bands(W, H, ["#0e1430", "#141c40", "#1c2650", "#26305e"]) + dots(W, Math.floor(H * 0.5), 40, ["#ffffff", "#c8c0ff"], 59);
      const r = rnd(61); let x = 0; while (x < W) { const w = 18 + Math.floor(r() * 16), h = 50 + Math.floor(r() * 60); s += `<rect x="${x}" y="${H - h}" width="${w}" height="${h}" fill="#1a1a34"/>`; for (let wy = H - h + 6; wy < H - 6; wy += 9) for (let wx = x + 3; wx < x + w - 4; wx += 6) if (r() > 0.45) s += `<rect x="${wx}" y="${wy}" width="3" height="4" fill="${r() > 0.3 ? "#ffd23f" : "#9ad8ff"}"/>`; x += w + 2; } return s; } },
  hearts: { name: "לבבות", title: "#ffffff", stroke: "#b0306a", sub: "#5a1a3a", fallback: ["heart", "flower", "birdheart", "pawsheart", "balloon", "cake"], swatch: "radial-gradient(#ff6b9a 22%,transparent 24%) 0 0/12px 12px,#ffe4ee",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#ffe4ee"/>`; const r = rnd(67); for (let y = 6; y < H; y += 22) for (let x = (y / 22) % 2 ? 4 : 15; x < W; x += 22) { const c = r() > 0.5 ? "#ff8ab0" : "#ffb0cc"; s += `<rect x="${x}" y="${y}" width="3" height="2" fill="${c}"/><rect x="${x + 4}" y="${y}" width="3" height="2" fill="${c}"/><rect x="${x - 1}" y="${y + 2}" width="9" height="2" fill="${c}"/><rect x="${x}" y="${y + 4}" width="7" height="2" fill="${c}"/><rect x="${x + 2}" y="${y + 6}" width="3" height="2" fill="${c}"/>`; } return s; } },
  picnic: { name: "פיקניק", title: "#ffffff", stroke: "#8a1a1a", sub: "#3a1a1a", fallback: ["cookies", "jam", "icecream", "sun", "ladybug", "butterfly"], swatch: "repeating-conic-gradient(#ff8a8a 0 25%,#fff 0 50%) 0 0/14px 14px",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#fff6f0"/>`; for (let x = 0; x < W; x += 16) s += `<rect x="${x}" y="0" width="8" height="${H}" fill="#ff8a8a" opacity=".45"/>`; for (let y = 0; y < H; y += 16) s += `<rect x="0" y="${y}" width="${W}" height="8" fill="#ff8a8a" opacity=".45"/>`; return s; } },
  colors: { name: "צבעים", title: "#ffffff", stroke: "#2b2140", sub: "#2b2140", fallback: ["rainbow", "balloon", "flower", "butterfly", "icecream", "heart"], swatch: "conic-gradient(#ff6b6b,#ffd23f,#6ad87a,#4aa8ff,#9b6bff,#ff6b6b)",
    bg: (W, H) => { const cols = ["#ffb3b3", "#ffd9a0", "#fff1a0", "#bdf0b0", "#b0dcff", "#d6c4ff", "#ffc4e4"]; let s = `<rect width="${W}" height="${H}" fill="#ffffff"/>`; const r = rnd(71);
      for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) s += `<rect x="${x + 1}" y="${y + 1}" width="14" height="14" fill="${cols[Math.floor(r() * cols.length)]}"/>`; return s; } },
  animals: { name: "חיות", title: "#ffffff", stroke: "#6a4a10", sub: "#4a3a10", fallback: ["dog", "cat", "rabbit", "elephant", "frog", "duck"], swatch: "radial-gradient(#d8c07a 20%,transparent 22%) 0 0/12px 12px,#fbf3d0",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#fbf3d0"/>`; const r = rnd(73);
      for (let y = 8; y < H; y += 26) for (let x = (y / 26) % 2 ? 6 : 20; x < W; x += 28) { const c = r() > 0.5 ? "#e2cc8a" : "#d8bf74";
        s += `<rect x="${x + 2}" y="${y + 5}" width="6" height="5" fill="${c}"/><rect x="${x}" y="${y + 1}" width="2" height="3" fill="${c}"/><rect x="${x + 3}" y="${y}" width="2" height="3" fill="${c}"/><rect x="${x + 6}" y="${y}" width="2" height="3" fill="${c}"/><rect x="${x + 9}" y="${y + 1}" width="2" height="3" fill="${c}"/>`; } return s; } },
  vehicles: { name: "כלי רכב", title: "#ffffff", stroke: "#1d3a5a", sub: "#1d3a5a", fallback: ["bus", "boat", "road", "wheel", "balloon", "house"], swatch: "linear-gradient(#8fd0f8 62%,#5a5a6a 62%)",
    bg: (W, H) => { const g = H - 44; let s = bands(W, g, ["#8fd0f8", "#a4daf8", "#bce4f8", "#d4eef8"]) + `<rect x="0" y="${g}" width="${W}" height="6" fill="#6ab84a"/><rect x="0" y="${g + 6}" width="${W}" height="${H - g - 6}" fill="#55556a"/>`;
      for (let x = 4; x < W; x += 22) s += `<rect x="${x}" y="${g + 22}" width="12" height="3" fill="#ffe14a"/>`;
      s += `<rect x="22" y="${g + 28}" width="34" height="9" fill="#ff5c5c"/><rect x="30" y="${g + 22}" width="18" height="7" fill="#ff5c5c"/><rect x="33" y="${g + 24}" width="5" height="4" fill="#cdeeff"/><rect x="40" y="${g + 24}" width="5" height="4" fill="#cdeeff"/><rect x="25" y="${g + 36}" width="7" height="5" fill="#222"/><rect x="45" y="${g + 36}" width="7" height="5" fill="#222"/>`;
      s += `<rect x="${W - 22}" y="${g - 34}" width="3" height="36" fill="#55556a"/><rect x="${W - 27}" y="${g - 50}" width="13" height="18" fill="#2b2b3a"/><rect x="${W - 24}" y="${g - 48}" width="7" height="4" fill="#ff5c5c"/><rect x="${W - 24}" y="${g - 43}" width="7" height="4" fill="#ffd23f"/><rect x="${W - 24}" y="${g - 38}" width="7" height="4" fill="#3ddc97"/>`; return s; } },
  shapes: { name: "צורות", title: "#ffffff", stroke: "#2b2140", sub: "#2b2140", fallback: ["star", "heart", "sun", "wheel", "balloon", "house"], swatch: "linear-gradient(45deg,#ff6b6b 25%,#fff7e0 25% 50%,#4aa8ff 50% 75%,#fff7e0 75%)",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#fff7e0"/>`; const r = rnd(79); const cols = ["#ff8a8a", "#ffd23f", "#6ad87a", "#6ab8ff", "#b48aff"];
      for (let i = 0; i < 26; i++) { const x = Math.floor(r() * (W - 14)), y = Math.floor(r() * (H - 14)), c = cols[i % cols.length], k = i % 3;
        if (k === 0) s += `<rect x="${x}" y="${y}" width="10" height="10" fill="${c}" opacity=".8"/>`;
        else if (k === 1) s += `<rect x="${x + 3}" y="${y}" width="6" height="12" fill="${c}" opacity=".8"/><rect x="${x}" y="${y + 3}" width="12" height="6" fill="${c}" opacity=".8"/><rect x="${x + 1}" y="${y + 1}" width="10" height="10" fill="${c}" opacity=".8"/>`;
        else s += `<polygon points="${x + 6},${y} ${x + 13},${y + 12} ${x - 1},${y + 12}" fill="${c}" opacity=".8"/>`; } return s; } },
  numbers: { name: "מספרים", title: "#ffe14a", stroke: "#1d3a2a", sub: "#e0f6e8", fallback: ["star", "medals", "cake", "balloon", "notes", "backpack"], swatch: "linear-gradient(#2f6a4a,#245a3e)",
    bg: (W, H) => { let s = `<rect width="${W}" height="${H}" fill="#2a6246"/>`; for (let x = 0; x < W; x += 12) s += `<rect x="${x}" y="0" width="1" height="${H}" fill="#3a7a5a" opacity=".5"/>`; for (let y = 0; y < H; y += 12) s += `<rect x="0" y="${y}" width="${W}" height="1" fill="#3a7a5a" opacity=".5"/>`;
      const r = rnd(83); const cols = ["#ffffff", "#ffd23f", "#ffb0cc", "#9ad8ff", "#b8f0a0"];
      for (let i = 0; i < 22; i++) s += `<text x="${8 + Math.floor(r() * (W - 16))}" y="${14 + Math.floor(r() * (H - 10))}" font-family="Rubik" font-weight="800" font-size="${12 + Math.floor(r() * 10)}" fill="${cols[i % cols.length]}" opacity=".45" text-anchor="middle">${(i % 9) + 1}</text>`; return s; } },
};
export const THEME_LIST = Object.entries(THEMES).map(([id, t]) => ({ id, name: t.name, swatch: t.swatch }));

export function pickTheme(text: string): string {
  if (/חנוכה|חנוכיה|סביבון|hanukkah|chanukah/i.test(text)) return "hanukkah";
  if (/דינוזאור|דינו |dinosaur|dino /i.test(text)) return "dinos";
  if (/לילה|שינה|ערש|שקט|רגוע|נומי|night|sleep|lullaby|bedtime/i.test(text)) return "night";
  if (/שלג|חורף|snow|winter/i.test(text)) return "winter";
  if (/ספארי|אריה|ג'ירפה|ג׳ירפה|זברה|safari|lion|giraffe|zebra/i.test(text)) return "safari";
  if (/חווה|חוות|פרה|תרנגול|farm|cow/i.test(text)) return "farm";
  if (/(^|\s)[הבל]?עיר(\s|$)|city|town/i.test(text)) return "city";
  if (/אהבה|אוהב|(^|\s)[הבל]?לב(\s|$)|love/i.test(text)) return "hearts";
  if (/פיקניק|picnic/i.test(text)) return "picnic";
  if (/מספר|ספירה|לספור|numbers|counting/i.test(text)) return "numbers";
  if (/צורות|shapes/i.test(text)) return "shapes";
  if (/צבע|colou?rs/i.test(text)) return "colors";
  if (/מכונית|מכוניות|רכב|אוטו|משאית|רכבת|אוטובוס|(^|\s)car(s)?(\s|$)|truck|train/i.test(text)) return "vehicles";
  if (/(^|\s)[הבל]?חיות(\s|$)|animals/i.test(text)) return "animals";
  if (/בוקר|שבת|morning/i.test(text)) return "morning";
  if (/(^|\s)[הבל]?ים(\s|$)|דגים|(^|\s)[הבל]?דג(\s|$)|חוף|גלים|sea|ocean|fish/i.test(text)) return "sea";
  if (/חלל|כוכב|space|rocket|star/i.test(text)) return "space";
  if (/מסיב|יום הולדת|ריקוד|party|dance|birthday/i.test(text)) return "confetti";
  if (/יער|עץ|forest|tree/i.test(text)) return "forest";
  if (/חיות|חי |חווה|טבע|פרח|animal|nature|farm|flower/i.test(text)) return "meadow";
  if (/שיר|שירים|מוזיקה|song|music|radio|רדיו/i.test(text)) return "rainbow";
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
  // "Series – part": a line of its own each, and no dash left at a line's edge (it lands on the wrong side in RTL)
  const parts = title.split(/\s+[–—-]\s+/);
  if (parts.length === 2 && parts[0] && parts[1]) return parts;
  let best = [title], bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    if (/^[–—-]$/.test(words[i]) || /^[–—-]$/.test(words[i - 1])) continue;
    const a = words.slice(0, i).join(" "), b = words.slice(i).join(" ");
    const d = Math.abs(a.length - b.length);
    if (d < bestDiff) { bestDiff = d; best = [a, b]; }
  }
  return best;
}

/** PNG bytes of an icon: one of ours ("star") or an official Yoto one ("y:<mediaId>"). */
export async function iconBytes(ref: string): Promise<Buffer> {
  if (ref.startsWith("p:")) {
    const { one } = await import("./db");
    const row = await one("select png from icon_png where id=$1", [ref.slice(2)]).catch(() => null);
    return row?.png ? Buffer.from(row.png, "base64") : iconPng("star");
  }
  if (!ref.startsWith("y:")) return iconPng(ref);
  try {
    const { one } = await import("./db");
    const row = await one("select url from yoto_icons where media_id=$1", [ref.slice(2)]);
    if (row?.url) { const r = await fetch(row.url, { signal: AbortSignal.timeout(8000) }); if (r.ok) return Buffer.from(await r.arrayBuffer()); }
  } catch {}
  return iconPng("star");
}

export type CoverOpts = { theme?: string; photo?: Buffer | null; iconRefs?: string[]; art?: Buffer | null };

/** The "podcast picture" cover (theme "podcast"): shown in the cover picker only for a card that has one. */
export const PODCAST_THEME = { id: "podcast", name: "תמונת הפודקאסט" };

function imgMime(b: Buffer) {
  return b[0] === 0x89 ? "image/png" : b.subarray(0, 4).toString() === "RIFF" ? "image/webp" : b.subarray(0, 3).toString() === "GIF" ? "image/gif" : "image/jpeg";
}

/** 638x1011 cover: background (theme or the user's photo), title, and up to 9 of the card's icons. */
export async function coverPng(title: string, subtitle: string, icons: string[], context = "", opts: CoverOpts = {}): Promise<Buffer> {
  const { measure } = await import("./cpu");
  return measure("cover", () => drawCover(title, subtitle, icons, context, opts));
}
async function drawCover(title: string, subtitle: string, icons: string[], context = "", opts: CoverOpts = {}): Promise<Buffer> {
  // the podcast's own picture: only when the card is set to it (or nothing else was chosen) and the picture came in
  if (opts.art && !opts.photo && (!opts.theme || opts.theme === "podcast")) return render(await podcastSvg(title, subtitle, icons, opts));
  const themeId = opts.theme && THEMES[opts.theme] ? opts.theme : pickTheme(context + " " + title);
  const th = THEMES[themeId];
  const W = 160, H = 253;
  const mime = opts.photo && opts.photo[0] === 0x89 ? "image/png" : "image/jpeg";
  const photo = opts.photo ? `<image href="data:${mime};base64,${opts.photo.toString("base64")}" x="0" y="0" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"/>
<rect width="${W}" height="90" fill="#000" opacity=".28"/>` : "";
  const bg = photo || th.bg(W, H);
  const lines = wrapTitle(title);
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.max(12, Math.min(26, Math.floor(150 / Math.max(5, longest * 0.62))));
  const titleFill = photo ? "#ffffff" : th.title, titleStroke = photo ? "#000000" : th.stroke;
  let text = "";
  lines.forEach((l, i) => {
    const y = 38 + i * (size + 6);
    text += `<text x="81" y="${y + 2}" font-size="${size}" fill="#1d1425" stroke="#1d1425" stroke-width="3">${esc(l)}</text>`;
    text += `<text x="80" y="${y}" font-size="${size}" fill="${titleFill}" stroke="${titleStroke}" stroke-width="0.5">${esc(l)}</text>`;
  });
  const subY = 38 + lines.length * (size + 6) - 2;
  if (subtitle) text += `<text x="80" y="${subY}" font-size="8" fill="${photo ? "#ffffff" : th.sub}">${esc(subtitle.slice(0, 40))}</text>`;
  // icons: the card's own (official ones included), topped up with the theme's pixel art
  const refs = [...new Set(opts.iconRefs?.length ? opts.iconRefs : icons)];
  const pick = (refs.length >= 9 ? refs : [...refs, ...th.fallback.filter((f) => !refs.includes(f))]).slice(0, photo ? 3 : 9);
  let art = "";
  if (photo) {
    // a photo cover keeps a small strip of three icons at the bottom
    for (const [i, n] of pick.entries()) {
      const b64 = (await iconBytes(n)).toString("base64");
      art += `<rect x="${32 + i * 34}" y="${H - 40}" width="30" height="30" fill="#1d1830"/><image href="data:image/png;base64,${b64}" x="${35 + i * 34}" y="${H - 37}" width="24" height="24" image-rendering="optimizeSpeed"/>`;
    }
  } else {
    const top = Math.max(subY + 10, 92);
    const cell = Math.min(50, Math.floor((H - top - 4) / 3));
    const px = Math.floor((cell - 4) / 16);
    for (const [i, n] of pick.entries()) {
      const x = 8 + (i % 3) * 50 + Math.floor((48 - 16 * px) / 2);
      const y = top + Math.floor(i / 3) * cell;
      // an official Yoto icon (y:) or one drawn for a track (p:) is a picture, not one of our pixel grids
      if (n.startsWith("y:") || n.startsWith("p:")) {
        const b64 = (await iconBytes(n)).toString("base64");
        art += `<image href="data:image/png;base64,${b64}" x="${x}" y="${y}" width="${16 * px}" height="${16 * px}" image-rendering="optimizeSpeed"/>`;
      } else art += gridRects(n, x, y, px);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="638" height="1011" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${bg}${art}
<g font-family="Rubik" font-weight="800" text-anchor="middle" direction="rtl">${text}</g></svg>`;
  return render(svg);
}

async function render(svg: string): Promise<Buffer> {
  const { Resvg } = await import("@resvg/resvg-js");
  const r = new Resvg(svg, { font: { fontFiles: [await fontFile()], loadSystemFonts: false, defaultFontFamily: "Rubik" } });
  return r.render().asPng();
}

/**
 * The podcast-picture cover: the show's artwork blurred and darkened over the whole card, the artwork itself sharp
 * in a rounded frame, the title above it and a strip of three of the card's icons below.
 */
async function podcastSvg(title: string, subtitle: string, icons: string[], opts: CoverOpts): Promise<string> {
  const W = 160, H = 253;
  const art = `data:${imgMime(opts.art!)};base64,${opts.art!.toString("base64")}`;
  const lines = wrapTitle(title);
  const longest = Math.max(...lines.map((l) => l.length));
  const size = Math.max(12, Math.min(24, Math.floor(150 / Math.max(5, longest * 0.62))));
  let text = "";
  lines.forEach((l, i) => {
    const y = 30 + i * (size + 5);
    text += `<text x="81" y="${y + 2}" font-size="${size}" fill="#000" opacity=".55">${esc(l)}</text>`;
    text += `<text x="80" y="${y}" font-size="${size}" fill="#ffffff" stroke="#000" stroke-width="0.5">${esc(l)}</text>`;
  });
  let below = 30 + (lines.length - 1) * (size + 5);
  if (subtitle) { below += 11; text += `<text x="80" y="${below}" font-size="8" fill="#ffffff">${esc(subtitle.slice(0, 40))}</text>`; }
  // the sharp picture: as big as fits between the title and the icon strip
  const top = below + 10, strip = H - 40;
  const side = Math.max(80, Math.min(132, strip - 8 - top));
  const x = Math.round((W - side) / 2);
  const refs = [...new Set(opts.iconRefs?.length ? opts.iconRefs : icons)].slice(0, 3);
  let strips = "";
  for (const [i, n] of refs.entries()) {
    const cx = Math.round(W / 2 - (refs.length * 34 - 4) / 2) + i * 34;
    strips += `<rect x="${cx}" y="${strip}" width="30" height="30" rx="5" fill="#000" opacity=".45"/>`;
    if (n.startsWith("y:") || n.startsWith("p:")) strips += `<image href="data:image/png;base64,${(await iconBytes(n)).toString("base64")}" x="${cx + 3}" y="${strip + 3}" width="24" height="24" image-rendering="optimizeSpeed"/>`;
    else strips += `<g shape-rendering="crispEdges">${gridRects(n, cx + 3, strip + 3, 1.5)}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="638" height="1011" viewBox="0 0 ${W} ${H}">
<defs><filter id="blur" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity=".5"/></filter>
<clipPath id="frame"><rect x="${x}" y="${top}" width="${side}" height="${side}" rx="10"/></clipPath>
<linearGradient id="shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".45"/><stop offset=".5" stop-color="#000" stop-opacity=".15"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></linearGradient></defs>
<image href="${art}" x="-30" y="-30" width="${W + 60}" height="${H + 60}" preserveAspectRatio="xMidYMid slice" filter="url(#blur)"/>
<rect width="${W}" height="${H}" fill="url(#shade)"/>
<rect x="${x}" y="${top}" width="${side}" height="${side}" rx="10" fill="#fff" filter="url(#shadow)"/>
<image href="${art}" x="${x}" y="${top}" width="${side}" height="${side}" preserveAspectRatio="xMidYMid slice" clip-path="url(#frame)"/>
<rect x="${x}" y="${top}" width="${side}" height="${side}" rx="10" fill="none" stroke="#fff" stroke-width="2.5"/>
${strips}
<g font-family="Rubik" font-weight="800" text-anchor="middle" direction="rtl">${text}</g></svg>`;
}



/** A 1200×630 link-preview picture (WhatsApp, Facebook…) for a library card: its cover and its name. */
export async function ogPng(title: string, coverB64: string | null, line2 = "כרטיס מוכן לנגן · מוסיפים בלחיצה") {
  const W = 1200, H = 630;
  const lines = wrapTitle(title.slice(0, 40));
  const size = lines.length > 1 ? 74 : 86;
  let text = "";
  lines.forEach((l, i) => {
    const y = 250 + i * (size + 14) - (lines.length - 1) * 40;
    text += `<text x="770" y="${y + 5}" font-size="${size}" fill="#1d1425" opacity=".18">${esc(l)}</text><text x="766" y="${y}" font-size="${size}" fill="#2b2140">${esc(l)}</text>`;
  });
  const dots = Array.from({ length: 16 * 9 }, (_, i) => `<circle cx="${(i % 16) * 78 + 30}" cy="${Math.floor(i / 16) * 78 + 30}" r="3" fill="#2b2140" opacity=".09"/>`).join("");
  const cover = coverB64 ? `<g transform="rotate(-4 250 315)"><rect x="92" y="54" width="348" height="551" rx="34" fill="#2b2140"/><rect x="80" y="40" width="348" height="551" rx="34" fill="#2b2140"/>
    <clipPath id="c"><rect x="88" y="48" width="332" height="535" rx="28"/></clipPath><image clip-path="url(#c)" href="data:image/png;base64,${coverB64}" x="88" y="48" width="332" height="535" preserveAspectRatio="xMidYMid slice" image-rendering="optimizeSpeed"/></g>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#fff6e4"/>${dots}
  <circle cx="1130" cy="60" r="190" fill="#ffd23f" opacity=".35"/><circle cx="560" cy="640" r="170" fill="#4cc9f0" opacity=".3"/><circle cx="1180" cy="600" r="150" fill="#ff5c8a" opacity=".25"/>
  ${cover}
  <g font-family="Rubik" font-weight="800" text-anchor="middle" direction="rtl">${text}
    <text x="766" y="445" font-size="34" fill="#6b6280">${esc(line2)}</text>
    <rect x="596" y="500" width="340" height="76" rx="38" fill="#ff5c8a" stroke="#2b2140" stroke-width="5"/>
    <text x="766" y="551" font-size="36" fill="#fff" direction="ltr">Yoto Studio</text>
  </g></svg>`;
  const { Resvg } = await import("@resvg/resvg-js");
  const r = new Resvg(svg, { font: { fontFiles: [await fontFile()], loadSystemFonts: false, defaultFontFamily: "Rubik" } });
  return r.render().asPng();
}
