// Draws the isometric pixel-art building site for the "under construction" page (lib/soon.ts) into public/soon/*.png.
// Run: node scripts/soon-art.mjs. Every pixel is computed here: boxes are projected 2:1 isometric (x = 2(X-Y),
// y = X+Y-2Z), filled per face in three shades, and vehicles, cards and cones get a dark one-pixel outline.
import { PNG } from "pngjs";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 320, H = 236, OX = 160, OY = 82;
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];
const K = hex("#181425");
const PAL = {
  yT: "#fadc3c", yL: "#e8b923", yR: "#c8a01e", yD: "#8a6a10",
  gT: "#d9d6d0", gL: "#bdb9b2", gR: "#a29d95", gD: "#7d786f",
  cT: "#9a9690", cL: "#827e78", cR: "#6c6863",
  plT: "#e9dcc5", plL: "#cbb89a", plR: "#b29f80",
  rdT: "#4a4757", rdL: "#3a3746", rdR: "#2e2b38",
  oT: "#fa9632", oL: "#e07a1a", oR: "#c4650f",
  wT: "#ffffff", wL: "#eef0f4", wR: "#d6d9e0",
  aT: "#aaafb9", aL: "#8f949e", aR: "#646978",
  bT: "#5abef0", pT: "#fa96aa", gnT: "#6ec846", rT: "#e63c3c", vT: "#965ac8",
  dirt: "#965f32", dirtD: "#5a371e", glass: "#5abef0",
};
const P = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, hex(v)]));

const buf = () => ({ px: new Array(W * H).fill(null) });
const proj = (X, Y, Z) => [OX + 2 * (X - Y), OY + (X + Y) - 2 * Z];
function put(b, x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H && c) b.px[y * W + x] = c; }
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
function line(b, [x0, y0], [x1, y1], c) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
  for (;;) { put(b, x0, y0, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
}
/** An axis-aligned box: top, the +Y face (front-left) and the +X face (front-right). */
function box(b, X, Y, Z, w, d, h, t, l, r) {
  const p = (x, y, z) => proj(x, y, z);
  poly(b, [p(X, Y + d, Z), p(X + w, Y + d, Z), p(X + w, Y + d, Z + h), p(X, Y + d, Z + h)], l);
  poly(b, [p(X + w, Y, Z), p(X + w, Y + d, Z), p(X + w, Y + d, Z + h), p(X + w, Y, Z + h)], r);
  poly(b, [p(X, Y, Z + h), p(X + w, Y, Z + h), p(X + w, Y + d, Z + h), p(X, Y + d, Z + h)], t);
}
const yBox = (b, X, Y, Z, w, d, h) => box(b, X, Y, Z, w, d, h, P.yT, P.yL, P.yR);
/** Draws into its own buffer, adds a dark outline around it, and lays it on `b`. */
function outlined(b, draw) {
  const t = buf(); draw(t);
  const o = t.px.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (t.px[y * W + x]) continue;
    const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const xx = x + dx, yy = y + dy; return xx >= 0 && yy >= 0 && xx < W && yy < H && t.px[yy * W + xx]; });
    if (n) o[y * W + x] = K;
  }
  for (let i = 0; i < o.length; i++) if (o[i]) b.px[i] = o[i];
}

/* ---------- pieces ---------- */
/** A stack of Yoto-style cards lying flat: white top, sides striped in the cards' colours. */
function cardStack(b, X, Y, Z, n) {
  const cols = [P.bT, P.pT, P.gnT, P.yT, P.rT, P.vT, P.oT];
  for (let i = 0; i < n; i++) {
    const c = cols[(X * 3 + Y + i) % cols.length];
    box(b, X, Y, Z + i, 3, 4, 1, P.wT, c, c);
  }
  // the top card's picture and a little star
  const [x, y] = proj(X + 1.5, Y + 2, Z + n);
  put(b, x, y - 1, P.yT); put(b, x - 1, y, P.yT); put(b, x + 1, y, P.yT); put(b, x, y, P.oT); put(b, x, y + 1, P.yT);
}
/** A Yoto-style card standing up (facing front-right), with its picture. */
function standingCard(b, X, Y, Z, art) {
  box(b, X, Y, Z, 0, 3, 5, P.wT, P.wL, P.wR);
  poly(b, [proj(X, Y + 0.5, Z + 2), proj(X, Y + 2.5, Z + 2), proj(X, Y + 2.5, Z + 4.4), proj(X, Y + 0.5, Z + 4.4)], art);
  const [x, y] = proj(X, Y + 1.5, Z + 3.2); put(b, x, y, P.yT); put(b, x - 1, y, P.yT); put(b, x + 1, y, P.yT); put(b, x, y - 1, P.yT); put(b, x, y + 1, P.yT);
  line(b, proj(X, Y + 0.6, Z + 1.2), proj(X, Y + 2.2, Z + 1.2), K);
}
function cone(b, X, Y) {
  outlined(b, (t) => {
    box(t, X, Y, 0, 1, 1, 0.5, P.oR, P.oR, P.oR);
    const [x, y] = proj(X + 0.5, Y + 0.5, 0.5);
    for (let i = 0; i < 4; i++) { put(t, x, y - i, i === 2 ? P.wT : P.oT); put(t, x - 1, y - i + 1, i === 2 ? P.wT : P.oL); }
  });
}
function barrier(b, X, Y) {
  outlined(b, (t) => {
    box(t, X, Y, 0, 0.5, 0.5, 2.5, P.aT, P.aL, P.aR); box(t, X + 3.5, Y, 0, 0.5, 0.5, 2.5, P.aT, P.aL, P.aR);
    for (let i = 0; i < 4; i++) box(t, X + i, Y, 1.5, 1, 0.5, 1, i % 2 ? P.rT : P.wT, i % 2 ? P.rT : P.wT, i % 2 ? P.rT : P.wL);
  });
}
/** The building going up: concrete slabs with columns between, open floors. */
function building(b, X, Y, w, d, floors) {
  for (let f = 0; f <= floors; f++) {
    const z = f * 6;
    box(b, X, Y, z, w, d, 1, P.gT, P.gL, P.gR);
    if (f === floors) break;
    for (const cx of [0, w / 2 - 0.5, w - 1]) for (const cy of [0, d / 2 - 0.5, d - 1]) box(b, X + cx, Y + cy, z + 1, 1, 1, 5, P.cT, P.cL, P.cR);
    // dark inner shadow so the floors read as open
    poly(b, [proj(X + 1, Y + d, z + 1), proj(X + w - 1, Y + d, z + 1), proj(X + w - 1, Y + d, z + 5), proj(X + 1, Y + d, z + 5)], hex("#8e8a84"));
    poly(b, [proj(X + w, Y + 1, z + 1), proj(X + w, Y + d - 1, z + 1), proj(X + w, Y + d - 1, z + 5), proj(X + w, Y + 1, z + 5)], hex("#7a766f"));
    for (const cx of [w / 2 - 0.5]) box(b, X + cx, Y + d - 1, z + 1, 1, 1, 5, P.cT, P.cL, P.cR);
    for (const cy of [d / 2 - 0.5]) box(b, X + w - 1, Y + cy, z + 1, 1, 1, 5, P.cT, P.cL, P.cR);
    box(b, X + w - 1, Y + d - 1, z + 1, 1, 1, 5, P.cT, P.cL, P.cR);
  }
}
/** A yellow tower crane: lattice mast, cab, jib along +X, counter-jib with weight along -X. Returns the hook point. */
function crane(b, X, Y, Hgt, jib, counter) {
  box(b, X - 1, Y - 1, 0, 4, 4, 1, P.aT, P.aL, P.aR);
  for (let z = 1; z < Hgt; z++) {
    const stripe = z % 3 === 0;
    box(b, X, Y, z, 2, 2, 1, P.yT, stripe ? P.yD : P.yL, stripe ? P.yD : P.yR);
  }
  // jib and counter-jib
  for (let i = -counter; i < jib; i++) box(b, X + 2 + i, Y + 0.5, Hgt, 1, 1, 1, P.yT, i % 2 ? P.yL : P.yD, P.yR);
  box(b, X - counter + 1, Y, Hgt - 2, 3, 2, 3, P.aT, P.aL, P.aR);
  // cab and apex with tie lines
  box(b, X, Y + 2, Hgt - 1, 2, 2, 3, P.oT, P.oL, P.oR);
  put(b, ...proj(X + 1, Y + 4, Hgt + 1), P.glass);
  for (let z = Hgt + 1; z < Hgt + 6; z++) box(b, X + 0.5, Y + 0.5, z, 1, 1, 1, P.yT, P.yL, P.yR);
  line(b, proj(X + 1, Y + 1, Hgt + 6), proj(X + 2 + jib, Y + 1, Hgt + 1), K);
  line(b, proj(X + 1, Y + 1, Hgt + 6), proj(X - counter + 2, Y + 1, Hgt + 1), K);
  return [X + 1 + jib, Y + 1, Hgt];
}
/** The excavator ("the tractor"): tracks, yellow body, cab, and an arm in one of three poses. */
function excavator(b, X, Y, pose) {
  outlined(b, (t) => {
    box(t, X, Y, 0, 7, 2, 1.5, P.aR, hex("#3d3a46"), hex("#2e2b38"));
    box(t, X, Y + 3, 0, 7, 2, 1.5, P.aR, hex("#3d3a46"), hex("#2e2b38"));
    box(t, X + 0.5, Y + 0.5, 1.5, 6, 4, 2, P.yT, P.yL, P.yR);
    box(t, X + 1, Y + 0.5, 3.5, 3, 3, 3, P.yT, P.yL, P.yR);
    poly(t, [proj(X + 4, Y + 1, 4), proj(X + 4, Y + 3, 4), proj(X + 4, Y + 3, 6), proj(X + 4, Y + 1, 6)], P.glass);
    // arm: boom up from the body, then the stick and bucket
    const lift = [0, 1.5, 3][pose];
    const a = [X + 6, Y + 2, 3.5], m = [X + 10, Y + 2, 7 + lift], e = [X + 13, Y + 2, 1.5 + lift * 1.5];
    for (let s = 0; s <= 1; s += 0.08) { const p = a.map((v, i) => v + (m[i] - v) * s); box(t, p[0], p[1], p[2], 1, 1, 1, P.yT, P.yL, P.yR); }
    for (let s = 0; s <= 1; s += 0.1) { const p = m.map((v, i) => v + (e[i] - v) * s); box(t, p[0], p[1], p[2], 1, 1, 1, P.yT, P.yL, P.yR); }
    box(t, e[0] - 0.5, e[1] - 0.5, e[2] - 1.5, 2, 2, 1.5, P.aT, P.aL, P.aR);
  });
}
/** A dump truck along the Y axis (driving toward the viewer's left), body colour T/L/R, cards in the bed. */
function truck(b, X, Y, T, L, R, withCards) {
  outlined(b, (t) => {
    // wheels
    for (const wy of [1, 4, 8]) { box(t, X - 0.5, Y + wy, 0, 1, 1.5, 1.5, hex("#2e2b38"), hex("#2e2b38"), hex("#3d3a46")); box(t, X + 4, Y + wy, 0, 0.5, 1.5, 1.5, hex("#2e2b38"), hex("#2e2b38"), hex("#3d3a46")); }
    box(t, X, Y, 1.5, 4, 10, 1, P.aT, P.aL, P.aR);
    // cab at the front (+Y)
    box(t, X, Y + 7, 2.5, 4, 3, 4, P.wT, P.wL, P.wR);
    poly(t, [proj(X + 0.5, Y + 10, 4.5), proj(X + 3.5, Y + 10, 4.5), proj(X + 3.5, Y + 10, 6), proj(X + 0.5, Y + 10, 6)], P.glass);
    // the bed
    box(t, X, Y, 2.5, 4, 6.5, 3, T, L, R);
    poly(t, [proj(X + 0.5, Y + 0.5, 5.5), proj(X + 3.5, Y + 0.5, 5.5), proj(X + 3.5, Y + 6, 5.5), proj(X + 0.5, Y + 6, 5.5)], hex("#5a371e"));
    if (withCards) { cardStack(t, X + 0.5, Y + 1, 4.5, 2); box(t, X + 0.6, Y + 5, 5.5, 2.5, 1, 1, P.pT, P.pT, P.pT); }
  });
}
/** A worker with a hard hat and a jackhammer (screen-space sprite, 7x11). */
const WORKER = ["..yyy..", ".yyyyy.", ".kkkkk.", "..sss..", "..sks..", ".ooooo.", "soyooos", "..ooo.a", "..BBB.a", "..B.B.A", "..k.k.A"];
const C2 = { y: P.yT, k: K, s: hex("#facda5"), o: P.oT, B: hex("#286ec8"), a: P.aT, A: P.aR };
function worker(b, X, Y) {
  const [x, y] = proj(X, Y, 0);
  WORKER.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== ".") put(b, x - 3 + i, y - 11 + j, C2[ch]); }));
}

/* ---------- the scene, in layers ---------- */
const base = buf();
// the plot and the road along its front-right edge
box(base, 0, 0, -3, 62, 62, 3, P.plT, P.plL, P.plR);
box(base, 50, 0, -3, 12, 62, 3.05, P.rdT, P.rdL, P.rdR);
for (let yy = 2; yy < 60; yy += 6) poly(base, [proj(55.5, yy, 0.05), proj(56.5, yy, 0.05), proj(56.5, yy + 3, 0.05), proj(55.5, yy + 3, 0.05)], P.wT);
// the pit the excavator is digging
box(base, 30, 32, -0.6, 10, 9, 0.65, hex("#7a4a26"), P.dirt, P.dirtD);
poly(base, [proj(31, 33, 0.06), proj(39, 33, 0.06), proj(39, 40, 0.06), proj(31, 40, 0.06)], hex("#5a371e"));
// back crane, building, cards on the roof and on the ground
const hook2 = crane(base, 32, 6, 44, 18, 7);
building(base, 10, 12, 16, 16, 4);
cardStack(base, 12, 14, 25, 3); cardStack(base, 19, 14, 25, 2); cardStack(base, 13, 21, 25, 4); cardStack(base, 20, 22, 25, 3);
for (const [cx, cy, n] of [[1, 28, 4], [4, 28, 3], [1, 33, 3], [4, 33, 5], [26, 50, 3], [30, 50, 4], [26, 55, 4], [30, 55, 2], [34, 52, 3]]) outlined(base, (t) => cardStack(t, cx, cy, 0, n));
const hook3 = crane(base, 44, 20, 34, 10, 6);
const hook1 = crane(base, 4, 40, 38, 22, 6);
// parked orange truck, cones and barriers
truck(base, 44, 46, P.oT, P.oL, P.oR, false);
for (const [cx, cy] of [[47, 58], [47, 54], [8, 56], [12, 56], [16, 56], [20, 56], [48, 2], [48, 6], [48, 10], [40, 31]]) cone(base, cx, cy);
barrier(base, 28, 42); barrier(base, 33, 42);


/* moving parts, each in its own picture */
const parts = {};
// cable + hoisted card for crane 1 (drawn hanging all the way; the page shortens the cable as it lifts)
for (const [name, hook, len, art] of [["hoist1", hook1, 24, P.pT], ["hoist3", hook3, 14, P.bT], ["hoist2", hook2, 18, null]]) {
  const p = buf();
  const top = proj(...hook);
  if (art) outlined(p, (t) => standingCard(t, hook[0] - 0.4, hook[1] - 1.5, hook[2] - len - 5.5, art));
  const y = top[1] + len * 2; put(p, top[0] - 1, y + 1, K); put(p, top[0], y, K); put(p, top[0] + 1, y + 1, K);
  parts[name] = { buf: p, top, len: len * 2 };
}
for (const pose of [0, 1, 2]) { const p = buf(); excavator(p, 18, 34, pose); parts["dig" + pose] = { buf: p }; }
{ const p = buf(); worker(p, 28, 46); worker(p, 39, 30); worker(p, 12, 47); parts.workers = { buf: p }; }
{ const p = buf(); truck(p, 51.5, 2, P.yT, P.yL, P.yR, true); parts.truck = { buf: p }; }

function png(b) {
  const img = new PNG({ width: W, height: H });
  for (let i = 0; i < W * H; i++) { const c = b.px[i] || [0, 0, 0, 0]; img.data.set(c, i * 4); }
  return PNG.sync.write(img);
}
mkdirSync(new URL("../public/soon/", import.meta.url), { recursive: true });
writeFileSync(new URL("../public/soon/base.png", import.meta.url), png(base));
for (const [k, v] of Object.entries(parts)) writeFileSync(new URL(`../public/soon/${k}.png`, import.meta.url), png(v.buf));
writeFileSync(new URL("../public/soon/meta.json", import.meta.url), JSON.stringify({ W, H, hoists: Object.fromEntries(Object.entries(parts).filter(([, v]) => v.top).map(([k, v]) => [k, { x: v.top[0], y: v.top[1], len: v.len }])) }));
console.log("ok", Object.keys(parts).join(","));
