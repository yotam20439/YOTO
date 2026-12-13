/**
 * "Under construction" page for the new address (myostudio.net) until the site moves there: a pixel-art building site
 * in the site's palette — two yellow tower cranes (one hoisting a Yoto-style card), a dump truck carrying cards,
 * workers with jackhammers, and a pile of cards waiting. One self-contained HTML page (inline SVG + CSS animation),
 * served by proxy.ts, so it needs nothing else from the site.
 */

/** The pictures are drawn by scripts/soon-art.mjs into public/soon/ (320x236, isometric pixel art); this lays them out
 *  and moves them: the hook cables shorten and the cards rise, the excavator digs, the truck drives along the road. */
const img = (n: string, cls = "") => `<image href="/soon/${n}.png" x="0" y="0" width="320" height="236" class="${cls}"/>`;
function scene(): string {
  return `<svg class="site" viewBox="0 0 320 236" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="אתר בנייה בפיקסלים: שלושה מנופים צהובים, אחד מרים כרטיס יוטו, בניין בבנייה, משטחים של כרטיסי יוטו, מחפר חופר, משאית נוסעת בכביש ופועלים עם פטישי אוויר">`
    + img("base") + img("truck", "truck") + img("dig0", "dig d0") + img("dig1", "dig d1") + img("dig2", "dig d2") + img("workers", "workers")
    + `<rect class="cable hoist1c" x="132" y="74" width="1" height="48" fill="#181425"/><rect class="cable hoist3c" x="228" y="90" width="1" height="28" fill="#181425"/><rect class="cable hoist2c" x="248" y="52" width="1" height="36" fill="#181425"/>` + img("hoist1", "load hoist1") + img("hoist3", "load hoist3") + img("hoist2", "load hoist2") + `</svg>`;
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
svg.site image{image-rendering:pixelated;image-rendering:crisp-edges}
.cable{transform-box:fill-box;transform-origin:top}
.hoist1c{animation:hoist1c 7s steps(29) infinite alternate}@keyframes hoist1c{from{transform:scaleY(1)}to{transform:scaleY(0.396)}}
.load.hoist1{animation:hoist1l 7s steps(29) infinite alternate}@keyframes hoist1l{from{transform:translateY(0)}to{transform:translateY(-29px)}}
.hoist3c{animation:hoist3c 5s steps(14) infinite alternate}@keyframes hoist3c{from{transform:scaleY(1)}to{transform:scaleY(0.500)}}
.load.hoist3{animation:hoist3l 5s steps(14) infinite alternate}@keyframes hoist3l{from{transform:translateY(0)}to{transform:translateY(-14px)}}
.hoist2c{animation:hoist2c 6s steps(20) infinite alternate}@keyframes hoist2c{from{transform:scaleY(1)}to{transform:scaleY(0.444)}}
.load.hoist2{animation:hoist2l 6s steps(20) infinite alternate}@keyframes hoist2l{from{transform:translateY(0)}to{transform:translateY(-20px)}}
.truck{animation:truck 11s steps(42) infinite alternate}@keyframes truck{from{transform:translate(0,0)}to{transform:translate(-84px,42px)}}
.dig{opacity:0;animation:dig 1.8s steps(1) infinite}.d1{animation-delay:-1.2s}.d2{animation-delay:-.6s}
@keyframes dig{0%{opacity:1}33.4%{opacity:0}100%{opacity:0}}
.workers{animation:jack .18s steps(2) infinite}@keyframes jack{50%{transform:translateY(-1px)}}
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
