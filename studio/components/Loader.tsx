/** Loading: the pixel radio, with pixel notes floating up out of it. For whole pages and screen changes. */
const NOTE = ["...XX.", "...X.X", "...X..", "...X..", ".XXX..", "XXXX..", ".XX..."];
function Note({ color }: { color: string }) {
  const px: React.ReactNode[] = [];
  NOTE.forEach((row, y) => [...row].forEach((c, x) => { if (c === "X") px.push(<rect key={`${x}${y}`} x={x} y={y} width="1.02" height="1.02" fill={color} />); }));
  return <svg viewBox="0 0 6 7" width="18" height="21" shapeRendering="crispEdges" aria-hidden="true">{px}</svg>;
}
export default function Loader({ label = "רגע, מכוונים את הרדיו…", page = true }: { label?: string; page?: boolean }) {
  return (
    <div className={`loader${page ? " page" : ""}`} role="status" aria-live="polite">
      <div className="lradio">
        <span className="lnote n1"><Note color="#ff5c8a" /></span>
        <span className="lnote n2"><Note color="#ffd23f" /></span>
        <span className="lnote n3"><Note color="#4cc9f0" /></span>
        <span className="lbox"><img src="/api/img/icon/radio" alt="" /></span>
      </div>
      {label && <p className="muted small">{label}</p>}
    </div>
  );
}
