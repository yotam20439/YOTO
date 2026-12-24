/**
 * The animated logo: a pixel lab flask whose rainbow liquid bubbles, with notes and pixel bubbles rising out of
 * its neck (the bubbles pop at the top) and a few sparks twinkling. Used as the loader and on the radio while it
 * plays. Pure SVG + CSS (styles under "animated flask" in globals.css), so it stops with reduced motion and with
 * the stop-animations link. The flask art is the logo's 24×24 grid (work file draw.py), rows 8–22.
 */
const FLASK = [
  ".........WWWWWW.........",
  "..........W..W..........",
  "..........Wh.W..........",
  "..........Wh.W..........",
  "..........Wh.W..........",
  ".........W.h..W.........",
  "........W.h....W........",
  ".......W.h......W.......",
  "......WPPPPPPPPPPW......",
  ".....WPPPPPPPPPPPPW.....",
  "....WYYYYYYYYYYYYYYW....",
  "....WBBBBBBBBBBBBBBW....",
  "....WGGGGGGGGGGGGGGW....",
  "....WVVVVVVVVVVVVVVW....",
  ".....WWWWWWWWWWWWWW.....",
];
const PAL: Record<string, string> = { W: "#f4efe6", h: "#8f88b5", P: "#ff5c8a", Y: "#fadc3c", B: "#5abef0", G: "#6ec846", V: "#965ac8" };
const TOP = 16; // the flask's first row in the picture; rows above it are where notes and bubbles rise
const NOTE = ["...XX.", "...X.X", "...X..", "...X..", ".XXX..", "XXXX..", ".XX..."];

// runs of one colour as single rects, built once
const GLASS: { x: number; y: number; w: number; c: string }[] = [];
FLASK.forEach((row, y) => {
  for (let x = 0; x < row.length; ) {
    const c = row[x];
    if (!PAL[c]) { x++; continue; }
    let e = x;
    while (row[e + 1] === c) e++;
    GLASS.push({ x, y: y + TOP, w: e - x + 1, c: PAL[c] });
    x = e + 1;
  }
});

const px = (x: number, y: number, c: string, k?: string) => <rect key={k} x={x} y={y} width="1.02" height="1.02" fill={c} />;
const note = (c: string) => NOTE.flatMap((r, y) => [...r].map((ch, x) => (ch === "X" ? px(x, y, c, `${x}-${y}`) : null)));

export default function Flask({ className = "" }: { className?: string }) {
  return (
    <svg className={`flaskanim ${className}`} viewBox="0 0 24 31" shapeRendering="crispEdges" aria-hidden="true" overflow="visible">
      {/* sparks around the neck */}
      <g className="fspark s1">{px(5, 17, "#6ec846")}</g>
      <g className="fspark s2">{px(17, 19, "#fadc3c")}</g>
      <g className="fspark s3">{px(7, 18, "#ff5c8a")}</g>
      <g className="fspark s4">{px(18, 22, "#fadc3c")}</g>
      {/* notes out of the neck */}
      <g className="fnote n1"><g transform="translate(5 7)">{note("#ff5c8a")}</g></g>
      <g className="fnote n2"><g transform="translate(13 7)">{note("#fadc3c")}</g></g>
      <g className="fnote n3"><g transform="translate(9 6)">{note("#5abef0")}</g></g>
      {/* pixel bubbles: rise out of the neck, then pop */}
      {[["b1", 11], ["b2", 12], ["b3", 10]].map(([k, x]) => (
        <g key={k} className={`fbub ${k}`}>
          <g className="dot">{px(Number(x), 14, "#fff")}</g>
          <g className="pop">{px(Number(x) - 1, 5, "#fff")}{px(Number(x) + 1, 5, "#fff")}{px(Number(x), 4, "#fff")}{px(Number(x), 6, "#fff")}</g>
        </g>
      ))}
      {/* the flask */}
      {GLASS.map((r, i) => <rect key={i} x={r.x} y={r.y} width={r.w + 0.02} height="1.02" fill={r.c} />)}
      {/* the surface sloshes */}
      <g className="fwave w1">{px(9, 23, "#ff5c8a")}{px(13, 23, "#ff5c8a")}</g>
      <g className="fwave w2">{px(11, 23, "#ff5c8a")}{px(15, 23, "#ff5c8a")}</g>
      {/* bubbles rising through the liquid */}
      {[["l1", 7], ["l2", 12], ["l3", 16], ["l4", 9]].map(([k, x]) => <g key={k} className={`fliq ${k}`}>{px(Number(x), 29, "#fff")}</g>)}
    </svg>
  );
}
