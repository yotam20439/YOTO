import Ico from "./Ico";

/** ★ for sharing to the library: up to three, filled for the ones earned. */
export default function Stars({ n, size, all }: { n: number; size?: number; all?: boolean }) {
  if (!n && !all) return null;
  return <span className="lvstars" title={`${n} כוכבי שיתוף`}>{[0, 1, 2].slice(0, all ? 3 : n).map((i) => <span key={i} className={i < n ? "on" : "off"}><Ico n="star" size={size} /></span>)}</span>;
}
