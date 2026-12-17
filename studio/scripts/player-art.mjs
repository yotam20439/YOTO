// Draws the pixel-art scene for the "under construction" page (lib/soon.ts) into public/soon/player-*.png:
// a boxy card player, almost finished, on a work platform. Its last side panel hangs on a hook above the gap,
// a hammer taps the top, a wrench turns a knob and a screwdriver works on the speaker. No brand marks.
// Run: node scripts/player-art.mjs (add --preview to also write /tmp/player-preview.png, all layers at 3x).
import { PNG } from "pngjs";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 320, H = 236, OX = 160, OY = 116;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const K = hex("#181425");
const C = Object.fromEntries(Object.entries({
  bodyT: "#ffc2cf", bodyL: "#fa96aa", bodyR: "#e0708a",
  knobT: "#fadc3c", knobL: "#e8b923", knobR: "#c8a01e",
  plT: "#e9dcc5", plL: "#cbb89a", plR: "#b29f80",
  dark: "#2e2b38", dark2: "#3d3a46", grille: "#8c3a52",
  wT: "#ffffff", wL: "#eef0f4", wR: "#d6d9e0",
  aT: "#c3c7cf", aL: "#8f949e", aR: "#646978",
  wood: "#965f32", woodD: "#5a371e", red: "#e63c3c", oT: "#fa9632", oR: "#c4650f",
  bT: "#5abef0", gnT: "#6ec846", yT: "#fadc3c", vT: "#965ac8", pT: "#fa96aa", spark: "#fff3a0",
}).map(([k, v]) => [k, hex(v)]));

const buf = () => ({ px: new Array(W * H).fill(null) });
const proj = (X, Y, Z) => [OX + 2 * (X - Y), OY + (X + Y) - 2 * Z];
function put(b, x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) b.px[y * W + x] = c; }
function poly(b, pts, c) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.ceil(Math.max(...ys)); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) {
      const px = x + 0.5, py = y + 0.5; let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (inside) put(b, x, y, c);
    }
}
function box(b, X, Y, Z, w, d, h, t, l, r) {
  const p = proj;
  poly(b, [p(X, Y + d, Z), p(X + w, Y + d, Z), p(X + w, Y + d, Z + h), p(X, Y + d, Z + h)], l);
  poly(b, [p(X + w, Y, Z), p(X + w, Y + d, Z), p(X + w, Y + d, Z + h), p(X + w, Y, Z + h)], r);
  poly(b, [p(X, Y, Z + h), p(X + w, Y, Z + h), p(X + w, Y + d, Z + h), p(X, Y + d, Z + h)], t);
}
function outlined(b, draw) {
  const t = buf(); draw(t);
  const o = t.px.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (t.px[y * W + x]) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W && yy < H && t.px[yy * W + xx]; })) o[y * W + x] = K;
  }
  for (let i = 0; i < o.length; i++) if (o[i]) b.px[i] = o[i];
}
/** A filled rectangle of length len and width wd from (x,y) along angle a (degrees), drawn flat on the screen. */
function bar(b, x, y, a, len, wd, c, off = 0) {
  const r = (a * Math.PI) / 180, ux = Math.cos(r), uy = Math.sin(r), vx = -uy, vy = ux;
  const s = off, e = off + len, h = wd / 2;
  poly(b, [[x + ux * s + vx * h, y + uy * s + vy * h], [x + ux * e + vx * h, y + uy * e + vy * h], [x + ux * e - vx * h, y + uy * e - vy * h], [x + ux * s - vx * h, y + uy * s - vy * h]], c);
}

/* ---------- the player: X,Y 0..40 footprint, 44 tall ---------- */
const PW = 40, PH = 44;
const onLeft = (X, Z) => proj(X, PW, Z);   // the +Y face, front-left
const onRight = (Y, Z) => proj(PW, Y, Z);  // the +X face, front-right
// the panel still missing: top part of the front-right face
const GAP = { y0: 20, y1: 40, z0: 22, z1: PH };

const base = buf();
// the work platform, with a few cards stacked and a cone
outlined(base, (t) => box(t, -12, -12, -3, PW + 24, PW + 24, 3, C.plT, C.plL, C.plR));
outlined(base, (t) => {
  box(t, 0, 0, 0, PW, PW, PH, C.bodyT, C.bodyL, C.bodyR);
  // a lighter band at the bottom (the base of the player)
  poly(t, [onLeft(0, 0), onLeft(PW, 0), onLeft(PW, 4), onLeft(0, 4)], C.wL);
  poly(t, [onRight(0, 0), onRight(PW, 0), onRight(PW, 4), onRight(0, 4)], C.wR);
  // knobs on the two side corners of the top
  box(t, 1, PW - 7, PH, 6, 6, 4, C.knobT, C.knobL, C.knobR);
  box(t, PW - 7, 1, PH, 6, 6, 4, C.knobT, C.knobL, C.knobR);
});
// speaker grille on the front-left face
for (let X = 6; X <= PW - 6; X += 4) for (let Z = 9; Z <= 33; Z += 4) { const [x, y] = onLeft(X, Z); put(base, x, y, C.grille); put(base, x + 1, y, C.grille); }
// pixel screen on the front-right face (below the gap), with a smile
poly(base, [onRight(4, 7), onRight(18, 7), onRight(18, 19), onRight(4, 19)], C.dark);
for (const [Y, Z] of [[8, 15], [14, 15], [7, 11], [9, 10], [11, 10], [13, 10], [15, 11]]) { const [x, y] = onRight(Y, Z); put(base, x, y, C.yT); put(base, x - 1, y, C.yT); }
// the gap: the inside shows, with wires and a little board
poly(base, [onRight(GAP.y0, GAP.z0), onRight(GAP.y1, GAP.z0), onRight(GAP.y1, GAP.z1), onRight(GAP.y0, GAP.z1)], C.dark);
poly(base, [onRight(GAP.y0 + 3, GAP.z0 + 3), onRight(GAP.y0 + 10, GAP.z0 + 3), onRight(GAP.y0 + 10, GAP.z0 + 10), onRight(GAP.y0 + 3, GAP.z0 + 10)], C.gnT);
for (let Y = GAP.y0 + 2; Y < GAP.y1 - 1; Y++) { const [x, y] = onRight(Y, GAP.z1 - 5 - Math.round(Math.sin(Y / 2) * 1.5)); put(base, x, y, C.red); const [x2, y2] = onRight(Y, GAP.z0 + 14 + Math.round(Math.cos(Y / 2.5) * 1.5)); put(base, x2, y2, C.bT); }
for (const Y of [GAP.y0 + 13, GAP.y0 + 16]) for (let Z = GAP.z0 + 3; Z < GAP.z0 + 9; Z++) { const [x, y] = onRight(Y, Z); put(base, x, y, C.yT); }
// the card slot on top, with a card going in
{ const a = proj(8, 20, PH), e = proj(PW - 8, 20, PH); for (let i = 0; i <= 1; i += 1 / 60) put(base, a[0] + (e[0] - a[0]) * i, a[1] + (e[1] - a[1]) * i, K), put(base, a[0] + (e[0] - a[0]) * i, a[1] + (e[1] - a[1]) * i + 1, K); }
outlined(base, (t) => {
  const p = (X, Z) => proj(X, 20, Z);
  poly(t, [p(11, PH), p(PW - 11, PH), p(PW - 11, PH + 15), p(11, PH + 15)], C.wT);
  const cols = [C.bT, C.pT, C.gnT, C.yT, C.vT];
  cols.forEach((c, i) => poly(t, [p(14, PH + 4 + i * 2), p(PW - 14, PH + 4 + i * 2), p(PW - 14, PH + 5 + i * 2), p(14, PH + 5 + i * 2)], c));
});
// a stack of cards and a cone on the platform
outlined(base, (t) => { const cols = [C.bT, C.pT, C.gnT, C.yT, C.vT]; for (let i = 0; i < 5; i++) box(t, PW + 3, 2, i, 5, 7, 1, C.wT, cols[i], cols[i]); });
outlined(base, (t) => { for (let i = 0; i < 6; i++) box(t, -6 + i * 0.4, PW + 3 + i * 0.4, i, 4 - i * 0.8, 4 - i * 0.8, 1, i % 2 ? C.wT : C.oT, i % 2 ? C.wL : C.oT, i % 2 ? C.wR : C.oR); });

/* ---------- moving parts, one image each ---------- */
const parts = {};
// the last panel on its hook, above its place (the page moves it up and down)
parts.panel = buf();
const LIFT = 22;
outlined(parts.panel, (t) => {
  const p = (Y, Z) => { const [x, y] = onRight(Y, Z); return [x, y - LIFT]; };
  poly(t, [p(GAP.y0, GAP.z0), p(GAP.y1, GAP.z0), p(GAP.y1, GAP.z1), p(GAP.y0, GAP.z1)], C.bodyR);
  // two screws waiting in the corners
  for (const [Y, Z] of [[GAP.y0 + 2, GAP.z1 - 2], [GAP.y1 - 2, GAP.z0 + 2]]) { const [x, y] = p(Y, Z); put(t, x, y, C.aT); put(t, x + 1, y, C.aR); }
  // the hook ring
  const [hx, hy] = p((GAP.y0 + GAP.y1) / 2, GAP.z1 + 1);
  for (const [dx, dy] of [[-1, -1], [0, -2], [1, -1], [-1, 0], [1, 0]]) put(t, hx + dx, hy + dy, C.aL);
});
const panelHook = (() => { const [x, y] = onRight((GAP.y0 + GAP.y1) / 2, GAP.z1 + 1); return [x, y - LIFT - 2]; })();

// the hammer at the left knob: up, and down with sparks
const knobL = proj(4, PW - 4, PH + 4), knobR = proj(PW - 4, 4, PH + 4);
function hammer(b, ang) {
  const px = knobL[0] - 30, py = knobL[1] + 18; // where the hand would hold it
  outlined(b, (t) => {
    bar(t, px, py, ang, 30, 3, C.wood);
    const r = (ang * Math.PI) / 180, hx = px + Math.cos(r) * 30, hy = py + Math.sin(r) * 30;
    bar(t, hx - Math.cos(r + Math.PI / 2) * 6, hy - Math.sin(r + Math.PI / 2) * 6, ang + 90, 12, 7, C.aL);
    bar(t, hx - Math.cos(r + Math.PI / 2) * 6, hy - Math.sin(r + Math.PI / 2) * 6, ang + 90, 4, 7, C.aT);
  });
}
// angle that puts the head on the knob, and one lifted well back
const downA = (Math.atan2(knobL[1] - 4 - (knobL[1] + 18), knobL[0] - 1 - (knobL[0] - 30)) * 180) / Math.PI;
parts.hammer0 = buf(); hammer(parts.hammer0, downA - 55);
parts.hammer1 = buf(); hammer(parts.hammer1, downA);
for (const [dx, dy] of [[4, -7], [7, -4], [-3, -9], [8, 0], [0, -11], [10, -8]]) put(parts.hammer1, knobL[0] + dx, knobL[1] + dy, C.spark), put(parts.hammer1, knobL[0] + dx + 1, knobL[1] + dy, C.yT);

// the wrench on the right knob, turning a little
function wrench(b, ang) {
  const [cx, cy] = [knobR[0], knobR[1] + 1];
  outlined(b, (t) => {
    bar(t, cx, cy, ang, 30, 4, C.aL, 5);
    // the open jaw around the knob
    for (let a2 = -150; a2 <= 150; a2 += 6) { const r = ((ang + 180 + a2) * Math.PI) / 180; for (let rr = 5; rr <= 8; rr++) put(t, cx + Math.cos(r) * rr * -1, cy + Math.sin(r) * rr * -1, C.aT); }
  });
}
parts.wrench0 = buf(); wrench(parts.wrench0, 10);
parts.wrench1 = buf(); wrench(parts.wrench1, 22);
parts.wrench2 = buf(); wrench(parts.wrench2, 34);

// the screwdriver on the speaker, twisting
function screwdriver(b, twist) {
  const [tx, ty] = onLeft(14, 21);
  const ang = 205; // pointing back up toward the face, from lower left
  const r = (ang * Math.PI) / 180;
  outlined(b, (t) => {
    bar(t, tx, ty, ang, 12, 2, C.aT);
    const hx = tx + Math.cos(r) * 12, hy = ty + Math.sin(r) * 12;
    bar(t, hx, hy, ang, 11, 6, C.red);
    bar(t, hx, hy, ang, 11, 2, twist ? C.oT : C.wT, 0);
  });
}
parts.screw0 = buf(); screwdriver(parts.screw0, 0);
parts.screw1 = buf(); screwdriver(parts.screw1, 1);

/* ---------- write ---------- */
function png(b, scale = 1) {
  const img = new PNG({ width: W * scale, height: H * scale });
  for (let y = 0; y < H * scale; y++) for (let x = 0; x < W * scale; x++) {
    const c = b.px[Math.floor(y / scale) * W + Math.floor(x / scale)], i = (y * W * scale + x) * 4;
    if (c) { img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; }
  }
  return PNG.sync.write(img);
}
mkdirSync(new URL("../public/soon/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/soon/player-base.png", import.meta.url), png(base));
for (const [k, v] of Object.entries(parts)) writeFileSync(new URL(`../public/soon/player-${k}.png`, import.meta.url), png(v));
writeFileSync(new URL("../public/soon/player-meta.json", import.meta.url), JSON.stringify({ W, H, hook: panelHook, lift: LIFT }));
if (process.argv.includes("--preview")) {
  for (const f of [["hammer0", "wrench0", "screw0"], ["hammer1", "wrench2", "screw1"]]) {
    const all = buf(); all.px = base.px.slice();
    for (const k of ["panel", ...f]) parts[k].px.forEach((c, i) => { if (c) all.px[i] = c; });
    for (let y = 0; y < panelHook[1]; y++) put(all, panelHook[0], y, K);
    writeFileSync(`/tmp/player-preview-${f[0]}.png`, png(all, 3));
  }
}
console.log("hook", panelHook, "knobs", knobL, knobR);
