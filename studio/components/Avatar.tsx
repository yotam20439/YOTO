/**
 * Each user's own pixel radio with eyes and a smile. The colors come from the user's id,
 * so the same person always gets the same radio, and different people get different ones.
 */
const GRID = [
  "...........a..",
  "..........a...",
  "...HHHHHHHH...",
  "...H......H...",
  ".SSSSSSSSSSSS.",
  "BSNSSSSSSKKSSB",
  "BBBBBBBBBBBBBB",
  "BBBEBBBBBBEBBB",
  "BBBEBBBBBBEBBB",
  "BCBBBBBBBBBBCB",
  "BBBMBBBBBBMBBB",
  "BBBBMMMMMMBBBB",
  ".BBBBBBBBBBBB.",
  ".LL........LL.",
];

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

export function avatarColors(seed: string) {
  const h = hash(seed || "?");
  const hue = h % 360, hue2 = (hue + 120 + ((h >> 9) % 120)) % 360;
  const light = 56 + ((h >> 17) % 14);
  return { body: `hsl(${hue} 78% ${light}%)`, stripe: `hsl(${hue2} 82% 60%)`, antenna: `hsl(${hue2} 70% 38%)`, knob: `hsl(${(hue2 + 40) % 360} 85% 45%)`, handle: `hsl(${hue} 55% 34%)`, cheek: "#ff8fb1", ink: "#2b2140" };
}

export default function Avatar({ seed, size = 34 }: { seed: string; size?: number }) {
  const c = avatarColors(seed);
  const fill: Record<string, string> = { B: c.body, S: c.stripe, a: c.antenna, H: c.handle, N: c.ink, K: c.knob, L: c.ink, E: c.ink, M: c.ink, C: c.cheek };
  const px: React.ReactNode[] = [];
  GRID.forEach((row, y) => [...row].forEach((ch, x) => { if (fill[ch]) px.push(<rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill={fill[ch]} />); }));
  return <svg className="avatar" width={size} height={size} viewBox="0 0 14 14" shapeRendering="crispEdges" aria-hidden="true">{px}</svg>;
}
