// Draws the site's share pictures, public/og.png (Hebrew) and public/og-en.png (English), with the Myostudio name.
// Run: npx tsx scripts/og-art.ts  (uses the site's own pixel icons and the Rubik font in ../art/fonts).
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Resvg } from "@resvg/resvg-js";
import { iconPng } from "../lib/art";

const W = 1200, H = 630;
const FONT = fileURLToPath(new URL("../../art/fonts/Rubik_800ExtraBold.ttf", import.meta.url));
const b64 = (n: string) => iconPng(n).toString("base64");
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function tile(x: number, y: number, n: string, s = 96) {
  return `<rect x="${x + 6}" y="${y + 7}" width="${s}" height="${s}" rx="20" fill="#2b2140"/><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="20" fill="#fff" stroke="#2b2140" stroke-width="5"/>`
    + `<image href="data:image/png;base64,${b64(n)}" x="${x + 15}" y="${y + 15}" width="${s - 30}" height="${s - 30}" image-rendering="optimizeSpeed"/>`;
}
function grid(x0: number, y0: number, names: string[]) {
  return names.map((n, i) => tile(x0 + (i % 3) * 116, y0 + Math.floor(i / 3) * 116, n)).join("");
}
function logo(x: number, y: number) {
  return `<rect x="${x + 8}" y="${y + 10}" width="124" height="124" rx="28" fill="#2b2140"/><rect x="${x}" y="${y}" width="124" height="124" rx="28" fill="#fff" stroke="#2b2140" stroke-width="6"/>`
    + `<image href="data:image/png;base64,${b64("radio")}" x="${x + 22}" y="${y + 22}" width="80" height="80" image-rendering="optimizeSpeed"/>`;
}
const stripes = ["#f0708f", "#f7d35c", "#7cc6e8", "#7edb9c", "#9b6fe0"].map((c, i) => `<rect x="${i * 240}" y="0" width="240" height="22" fill="${c}"/>`).join("");
const bg = `<rect width="${W}" height="${H}" fill="#fff4dc"/><circle cx="110" cy="560" r="170" fill="#ffd3d8" opacity=".8"/><circle cx="1110" cy="590" r="130" fill="#d4ebe8"/>${stripes}`;

/** How wide a piece of text comes out, in pixels (drawn once on its own and measured). */
function width(str: string, size: number, dir = "rtl") {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="120"><text x="10" y="90" font-family="Rubik" font-weight="800" font-size="${size}" direction="${dir}" text-anchor="start">${esc(str)}</text></svg>`;
  const img = new Resvg(svg, { font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: "Rubik" } }).render();
  const px = img.pixels, iw = img.width, ih = img.height;
  let min = 1200, max = 0;
  for (let y = 0; y < ih; y++) for (let x = 0; x < iw; x++) if (px[(y * iw + x) * 4 + 3] > 0) { min = Math.min(min, x); max = Math.max(max, x); }
  return max - min + 1;
}

function render(svg: string, out: string) {
  const r = new Resvg(svg, { font: { fontFiles: [FONT], loadSystemFonts: false, defaultFontFamily: "Rubik" } });
  writeFileSync(fileURLToPath(new URL(`../public/${out}`, import.meta.url)), r.render().asPng());
}

// Hebrew: icons on the left, text on the right. Hebrew and Latin words are placed one by one (the renderer doesn't
// order mixed right-to-left lines reliably).
const R = 1118, gap = 18;
const w1 = width("וסיפורים", 64), w2 = width("לכרטיסי", 64), w3 = width("Yoto", 64, "ltr");
const hx = R - w1 - 44; // where the marked words end, leaving room for the yellow mark
const he = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}
  ${grid(50, 130, ["moon", "star", "star", "frog", "balloon", "duck", "heart", "sun", "star"])}
  ${logo(516, 80)}
  <g font-family="Rubik" font-weight="800">
    <text x="666" y="172" font-size="80" fill="#2b2140" direction="ltr">Myo<tspan fill="#ff5c8a">studio</tspan></text>
    <rect x="${hx - w2 - gap - w3 - 14}" y="322" width="${w2 + gap + w3 + 28}" height="76" rx="12" fill="#ffd23f"/>
    <g text-anchor="end" direction="rtl">
      <text x="${R}" y="308" font-size="64" fill="#2b2140">${esc("פודקאסטים, שירים")}</text>
      <text x="${R}" y="384" font-size="64" fill="#2b2140">${esc("וסיפורים")}</text>
      <text x="${hx}" y="384" font-size="64" fill="#2b2140">${esc("לכרטיסי")}</text>
      <text x="${R}" y="486" font-size="34" fill="#5b5070">${esc("מדביקים קישור, והכרטיס בנגן. בחינם.\u200f")}</text>
    </g>
    <text x="${hx - w2 - gap - w3}" y="384" font-size="64" fill="#2b2140" direction="ltr">Yoto</text>
  </g></svg>`;
render(he, "og.png");

// English: text on the left, icons on the right
const en = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${bg}
  ${logo(80, 70)}
  ${grid(800, 120, ["star", "star", "moon", "duck", "balloon", "frog", "star", "sun", "heart"])}
  <g font-family="Rubik" font-weight="800">
    <text x="240" y="166" font-size="84" fill="#2b2140">Myo<tspan fill="#ff5c8a">studio</tspan></text>
    <text x="80" y="302" font-size="58" fill="#2b2140">Podcasts, songs</text>
    <text x="80" y="376" font-size="58" fill="#2b2140">and stories</text>
    <rect x="72" y="400" width="452" height="80" rx="12" fill="#ffd23f"/>
    <text x="84" y="462" font-size="58" fill="#2b2140">as Yoto cards</text>
    <text x="80" y="550" font-size="30" fill="#5b5070">Paste a link, and the card is on your player. Free.</text>
  </g></svg>`;
render(en, "og-en.png");
console.log("drew og.png and og-en.png");
