import Ico from "./Ico";
import { LEVELS, levelOf } from "@/lib/levels";

/** Account page: your studio creature, how far to the next one, and the whole ladder. */
export default function LevelPanel({ score }: { score: number }) {
  const l = levelOf(score);
  return (
    <div className="panel" id="level">
      <h3><Ico n="star" />הדרגה שלי בסטודיו</h3>
      <div className="lvhero">
        <span className="lvbig"><Ico n={l.icon} size={84} /></span>
        <div>
          <b className="lvname">{l.name}</b>
          <i className="lvbar big"><i style={{ width: `${l.pct}%` }} /></i>
          <p className="small muted" style={{ margin: "6px 0 0" }}>{l.next ? `עוד ${l.next.left} ${l.next.left === 1 ? "כרטיס" : "כרטיסים"} עד ${l.next.name}` : "הגעת לדרגה הגבוהה ביותר. אגדה!"}</p>
        </div>
      </div>
      <ol className="lvladder">
        {LEVELS.map((x, i) => (
          <li key={x.icon} className={i < l.index ? "past" : i === l.index ? "now" : "future"}>
            <Ico n={x.icon} size={34} /><span><b>{x.name}</b><small className="muted">{x.min === 0 ? "בהתחלה" : x.min === 1 ? "מהכרטיס הראשון" : `מ-${x.min} כרטיסים`}</small></span>
          </li>
        ))}
      </ol>
      <p className="small muted">כל כרטיס שבונים כאן שווה נקודה, וכרטיס שמוסיפים מהספרייה חצי נקודה.</p>
    </div>
  );
}
