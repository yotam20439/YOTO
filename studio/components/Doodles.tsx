// Scattered pixel-art doodles (the same 16x16 icons we put on Yoto cards) floating behind the page.
const SPOTS: { n: string; top: string; side: "left" | "right"; off: string; size: number; rot: number; tile?: boolean; delay: number }[] = [
  { n: "star", top: "6%", side: "left", off: "3%", size: 44, rot: -12, delay: 0 },
  { n: "rainbow", top: "14%", side: "right", off: "4%", size: 64, rot: 8, tile: true, delay: 1.2 },
  { n: "rabbit", top: "30%", side: "left", off: "1.5%", size: 56, rot: 6, tile: true, delay: 0.6 },
  { n: "balloon", top: "40%", side: "right", off: "2%", size: 52, rot: -6, delay: 2.1 },
  { n: "moon", top: "55%", side: "left", off: "4%", size: 50, rot: -4, tile: true, delay: 1.6 },
  { n: "frog", top: "66%", side: "right", off: "3.5%", size: 58, rot: 10, tile: true, delay: 0.3 },
  { n: "heart", top: "78%", side: "left", off: "2.5%", size: 40, rot: 14, delay: 2.6 },
  { n: "notes", top: "86%", side: "right", off: "5%", size: 46, rot: -10, delay: 1 },
  { n: "butterfly", top: "22%", side: "left", off: "11%", size: 36, rot: 18, delay: 3 },
  { n: "icecream", top: "48%", side: "right", off: "11%", size: 38, rot: 12, delay: 2.4 },
  { n: "sun", top: "72%", side: "left", off: "11%", size: 38, rot: 0, delay: 0.9 },
  { n: "duck", top: "92%", side: "left", off: "8%", size: 44, rot: -8, tile: true, delay: 1.9 },
];

export default function Doodles() {
  return (
    <div className="doodles" aria-hidden="true">
      {SPOTS.map((s, i) => (
        <span
          key={i}
          className={`doodle${s.tile ? " tile" : ""}${i >= 8 ? " far" : ""}`}
          style={{ top: s.top, [s.side]: s.off, width: s.size, height: s.size, ["--r" as any]: `${s.rot}deg`, animationDelay: `${s.delay}s` }}
        >
          <img src={`/api/img/icon/${s.n}`} alt="" />
        </span>
      ))}
    </div>
  );
}

/** A little parade of icons, for headers. */
export function Parade({ names, size = 46 }: { names: string[]; size?: number }) {
  return (
    <div className="parade" aria-hidden="true">
      {names.map((n, i) => (
        <span key={n + i} className="tile" style={{ width: size, height: size, animationDelay: `${i * 0.15}s` }}>
          <img src={`/api/img/icon/${n}`} alt="" />
        </span>
      ))}
    </div>
  );
}

export function Px({ name, size = 28, tile = true }: { name: string; size?: number; tile?: boolean }) {
  return (
    <span className={`px${tile ? " tile" : ""}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src={`/api/img/icon/${name}`} alt="" />
    </span>
  );
}
