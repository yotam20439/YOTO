/**
 * "Under construction" page for the new address (myostudio.net) until the site moves there: a pixel-art building site
 * in the site's palette — two yellow tower cranes (one hoisting a Yoto-style card), a dump truck carrying cards,
 * workers with jackhammers, and a pile of cards waiting. One self-contained HTML page (inline SVG + CSS animation),
 * served by proxy.ts, so it needs nothing else from the site.
 */

const C: Record<string, string> = {
  k: "#181425", y: "#fadc3c", Y: "#c8a01e", r: "#e63c3c", o: "#fa9632", b: "#5abef0", B: "#286ec8",
  g: "#6ec846", G: "#3e8a2e", p: "#fa96aa", w: "#ffffff", s: "#facda5", n: "#965f32", d: "#5a371e",
  a: "#aaafb9", A: "#646978", v: "#965ac8", c: "#f4e9d8", e: "#e7d6bd",
};

/** A sprite from rows of letters (see C; "." is empty), as SVG rects at (x, y). */
function sprite(rows: string[], x: number, y: number, swap: Record<string, string> = {}): string {
  let out = "";
  rows.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      const ch = row[i];
      if (ch === ".") { i++; continue; }
      let n = 1;
      while (row[i + n] === ch) n++;
      const col = C[swap[ch] || ch] || ch;
      out += `<rect x="${x + i}" y="${y + j}" width="${n}" height="1" fill="${col}"/>`;
      i += n;
    }
  });
  return out;
}
const rect = (x: number, y: number, w: number, h: number, col: string) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C[col] || col}"/>`;
/** A one-pixel line (Bresenham). */
function line(x0: number, y0: number, x1: number, y1: number, col: string): string {
  let out = ""; const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy, x = x0, y = y0;
  for (;;) { out += rect(x, y, 1, 1, col); if (x === x1 && y === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x += sx; } if (e2 <= dx) { err += dx; y += sy; } }
  return out;
}

/** A Yoto-style card: white card, a coloured picture with a little star, two lines of "text". */
const CARD = [
  ".kkkkkkk.",
  "kwwwwwwwk",
  "kwxxxxxwk",
  "kwxxyxxwk",
  "kwxyyyxwk",
  "kwxxyxxwk",
  "kwxxxxxwk",
  "kwwwwwwwk",
  "kwkkkkwwk",
  "kwwwwwwwk",
  "kwkkkwwwk",
  "kwwwwwwwk",
  ".kkkkkkk.",
];
const card = (x: number, y: number, art: string) => sprite(CARD, x, y, { x: art });

/** A tower crane: lattice mast from the ground up, a cab, a long jib with a counter-jib and its weight. */
function crane(x: number, ground: number, top: number, jibL: number, jibR: number): string {
  let s = "";
  // mast: two outlined yellow posts with zigzag bracing
  s += rect(x, top, 1, ground - top, "k") + rect(x + 6, top, 1, ground - top, "k");
  s += rect(x + 1, top, 1, ground - top, "y") + rect(x + 5, top, 1, ground - top, "y");
  for (let y = top + 2; y < ground - 4; y += 6) s += line(x + 2, y, x + 4, y + 3, "Y") + line(x + 4, y + 3, x + 2, y + 6, "Y");
  for (let y = top; y < ground; y += 6) s += rect(x + 1, y, 5, 1, "y");
  // concrete base
  s += rect(x - 3, ground - 3, 13, 3, "a") + rect(x - 3, ground - 3, 13, 1, "A");
  // jib and counter-jib (outlined lattice)
  const jy = top - 4;
  s += rect(x - jibL, jy, jibL + jibR + 7, 1, "k") + rect(x - jibL, jy + 3, jibL + jibR + 7, 1, "k");
  s += rect(x - jibL, jy + 1, jibL + jibR + 7, 2, "y");
  for (let i = x - jibL + 1; i < x + jibR + 6; i += 4) s += rect(i, jy + 1, 1, 2, "Y");
  s += rect(x - jibL - 1, jy, 1, 4, "k") + rect(x + jibR + 7, jy, 1, 4, "k");
  // counterweight
  s += rect(x - jibL + 1, jy + 4, 8, 5, "k") + rect(x - jibL + 2, jy + 5, 6, 3, "A") + rect(x - jibL + 2, jy + 5, 6, 1, "a");
  // apex and ties
  s += rect(x + 2, jy - 7, 3, 7, "k") + rect(x + 3, jy - 6, 1, 6, "y");
  s += line(x + 3, jy - 7, x - jibL + 4, jy - 1, "A") + line(x + 3, jy - 7, x + jibR + 2, jy - 1, "A");
  // cab
  s += sprite(["kkkkkkk", "kbbwbbk", "kbbbbbk", "kyyyyyk", "kkkkkkk"], x, jy + 4);
  return s;
}

/** A worker in a hard hat and a vest, holding a jackhammer (the hammer jitters with .jack). */
const WORKER = [
  "....yyyyy.....",
  "...yyyyyyy....",
  "..kkkkkkkkk...",
  "...sssssss....",
  "...sksssks....",
  "...sssssss....",
  "....sssss.....",
  "..ooooyoooo...",
  ".soooyoooooss.",
  ".s.ooyoooo..s.",
  "...ooyoooo....",
  "...BBBBBBB....",
  "...BBB.BBB....",
  "...BBB.BBB....",
  "...BBB.BBB....",
  "..kkkk.kkkk...",
];
const HAMMER = [
  "kkkkkk",
  ".kAAk.",
  ".kaAk.",
  ".kaAk.",
  ".kaAk.",
  ".kAAk.",
  "..kk..",
  "..kk..",
];
function worker(x: number, ground: number, cls: string): string {
  return `<g class="${cls}">${sprite(WORKER, x, ground - 16)}<g class="jack">${sprite(HAMMER, x + 10, ground - 8)}</g>`
    + `<g class="dust">${rect(x + 9, ground - 2, 1, 1, "e")}${rect(x + 15, ground - 3, 1, 1, "e")}${rect(x + 8, ground - 4, 1, 1, "c")}${rect(x + 16, ground - 1, 2, 1, "e")}</g></g>`;
}

/** A yellow dump truck carrying a few cards in its bed. */
const TRUCK = [
  "......................kkkkkkk.",
  "......................kbbwbbk.",
  "......................kbbbbbk.",
  ".kkkkkkkkkkkkkkkkkk...kbbbbbk.",
  ".kyyyyyyyyyyyyyyyyk...kyyyyyk.",
  ".kyyyyyyyyyyyyyyyyk...kyyyyykk",
  ".kYYYYYYYYYYYYYYYYkkkkkyyyyyyk",
  ".kkkkkkkkkkkkkkkkkkyyyyyyyyyyk",
  "..kkkk.......kkkk.kkkkkkkkkkkk",
  ".kAkkAk.....kAkkAk.....kAkkAk.",
  ".kkAAkk.....kkAAkk.....kkAAkk.",
  "..kkkk.......kkkk.......kkkk..",
];
function truck(x: number, ground: number): string {
  const top = ground - 12;
  // cards sticking out of the bed, then the truck in front of them
  return `<g class="truck">${card(x + 3, top - 6, "b")}${card(x + 8, top - 8, "p")}${card(x + 12, top - 5, "g")}${sprite(TRUCK, x, top)}</g>`;
}

function scene(): string {
  const W = 200, H = 112, G = 96;
  let s = "";
  // sky band, far hills and ground
  s += rect(0, 0, W, H, "#fff6e4");
  for (let i = 0; i < 7; i++) s += rect(10 + i * 31, 18 + (i % 3) * 5, 14, 2, "#ffe9c2") + rect(13 + i * 31, 16 + (i % 3) * 5, 8, 2, "#ffe9c2");
  s += rect(0, G, W, H - G, "n") + rect(0, G, W, 1, "d");
  for (let i = 0; i < W; i += 7) s += rect(i + (i % 3), G + 4 + (i % 5), 2, 1, "d");
  // the pile of cards waiting, behind everything (back row, then front row)
  const arts = ["b", "p", "g", "y", "r", "v", "o", "b", "g", "p"];
  for (let i = 0; i < 5; i++) s += card(150 + i * 8, G - 26 + (i % 2), arts[i]);
  for (let i = 0; i < 6; i++) s += card(146 + i * 8, G - 14 + ((i + 1) % 2), arts[i + 4]);
  s += card(160, G - 36, "r") + card(170, G - 37, "y");
  // cranes (the left one hoists a card)
  s += crane(44, G, 30, 22, 46) + crane(124, G, 40, 18, 34);
  const jy1 = 26, jy2 = 36;
  s += `<g class="trolley1">${rect(68, jy1 + 4, 5, 2, "k")}<rect class="cable1" x="70" y="${jy1 + 6}" width="1" height="26" fill="${C.k}"/>`
    + `<g class="load1">${rect(69, jy1 + 32, 3, 1, "k")}${line(69, jy1 + 32, 67, jy1 + 35, "k")}${line(71, jy1 + 32, 73, jy1 + 35, "k")}${card(66, jy1 + 35, "p")}</g></g>`;
  s += `<g class="trolley2">${rect(146, jy2 + 4, 5, 2, "k")}<rect class="cable2" x="148" y="${jy2 + 6}" width="1" height="16" fill="${C.k}"/>`
    + `<g class="load2">${sprite(["..kkk..", ".k...k.", ".k....."], 145, jy2 + 22)}</g></g>`;
  // safety barrier and cones
  for (let i = 0; i < 3; i++) s += sprite([".kk.", ".ok.", "kowk", "kook", "kkkk"], 3 + i * 5, G - 5);
  for (let i = 0; i < 2; i++) s += sprite([".kk.", ".ok.", "kowk", "kook", "kkkk"], 138 + i * 5, G - 5);
  // machine and people
  s += truck(70, G);
  s += worker(19, G, "w1") + worker(100, G, "w2");
  return `<svg class="site" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" role="img" aria-label="אתר בנייה: מנופים, משאית ופועלים בונים את הבית החדש של Yoto Studio">${s}</svg>`;
}

export const SOON_HTML = `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Yoto Studio · בונים בית חדש</title>
<link rel="icon" href="/icon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Rubik:wght@500;700;800&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}html,body{margin:0}
body{min-height:100vh;background:#fff6e4;color:#2a2238;font-family:Rubik,system-ui,Arial,sans-serif;display:flex;flex-direction:column;align-items:center}
.tape{width:100%;height:22px;background:repeating-linear-gradient(-45deg,#fadc3c 0 18px,#181425 18px 36px);border-bottom:3px solid #181425}
main{width:min(980px,100%);padding:22px 16px 30px;text-align:center}
h1{font-size:clamp(28px,6vw,46px);margin:8px 0 6px;font-weight:800;letter-spacing:-.5px}
.sub{font-size:clamp(16px,3.4vw,20px);color:#6f6680;margin:0 auto 18px;max-width:640px;line-height:1.5}
.frame{border:4px solid #181425;border-radius:14px;background:#fff6e4;box-shadow:8px 8px 0 #181425;overflow:hidden}
svg.site{display:block;width:100%;height:auto;image-rendering:pixelated}
.box{display:inline-block;margin-top:22px;background:#fff;border:3px solid #181425;border-radius:14px;box-shadow:5px 5px 0 #181425;padding:14px 20px;font-size:17px;line-height:1.6}
.box a{color:#ff6b4a;font-weight:800;white-space:nowrap}
.sign{display:inline-flex;gap:8px;align-items:center;background:#fadc3c;border:3px solid #181425;border-radius:10px;padding:6px 14px;font-weight:800;box-shadow:4px 4px 0 #181425;transform:rotate(-2deg)}
/* the building site moves in small pixel steps */
.trolley1{animation:t1 9s steps(18) infinite alternate}
@keyframes t1{from{transform:translateX(0)}to{transform:translateX(40px)}}
.cable1{transform-box:fill-box;transform-origin:top;animation:c1 4.5s steps(12) infinite alternate}
.load1{animation:l1 4.5s steps(12) infinite alternate}
@keyframes c1{from{transform:scaleY(1)}to{transform:scaleY(.35)}}
@keyframes l1{from{transform:translateY(0)}to{transform:translateY(-17px)}}
.trolley2{animation:t2 7s steps(14) infinite alternate-reverse}
@keyframes t2{from{transform:translateX(-14px)}to{transform:translateX(16px)}}
.cable2{transform-box:fill-box;transform-origin:top;animation:c2 3.5s steps(8) infinite alternate}
.load2{animation:l2 3.5s steps(8) infinite alternate}
@keyframes c2{from{transform:scaleY(1)}to{transform:scaleY(.5)}}
@keyframes l2{from{transform:translateY(0)}to{transform:translateY(-8px)}}
.truck{animation:tr 12s steps(48) infinite alternate}
@keyframes tr{from{transform:translateX(-36px)}to{transform:translateX(18px)}}
.jack{animation:j .16s steps(2) infinite}
.w2 .jack{animation-delay:.08s}
@keyframes j{0%{transform:translateY(0)}50%{transform:translateY(-1px)}}
.dust{animation:du .5s steps(2) infinite}
@keyframes du{0%{opacity:1;transform:translateY(0)}50%{opacity:.4;transform:translateY(-1px)}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<div class="tape" aria-hidden="true"></div>
<main>
<span class="sign">🚧 בעבודה</span>
<h1>בונים ל-Yoto Studio בית חדש</h1>
<p class="sub">הכרטיסים מחכים בערימה, המנופים כבר מרימים. בקרוב ממש האתר יעבור לכאן, לכתובת החדשה שלו.</p>
<div class="frame">${scene()}</div>
<div class="box">בינתיים הכול ממשיך לעבוד כרגיל ב-<a href="https://stud-yo.vercel.app">stud-yo.vercel.app</a><br>כשנעבור, הכתובת הישנה תעביר לכאן לבד.</div>
</main>
<div class="tape" aria-hidden="true" style="margin-top:auto"></div>
</body></html>`;
