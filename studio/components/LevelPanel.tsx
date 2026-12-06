import Ico from "./Ico";
import { LEVELS, levelOf, starsOf, founderLevel, FOUNDER } from "@/lib/levels";
import Stars from "./Stars";

/** Account page: your studio creature, how far to the next one, and the whole ladder. */
export default function LevelPanel({ score, shares, founder }: { score: number; shares: number; founder?: boolean }) {
  const l = founder ? founderLevel(score) : levelOf(score);
  const s = starsOf(shares);
  return (
    <div className="panel" id="level">
      <h3><Ico n="star" />הדרגה שלי בסטודיו</h3>
      <div className="lvhero">
        <span className="lvbig"><Ico n={l.icon} size={84} /></span>
        <div>
          <b className="lvname">{l.name}</b>
          <i className="lvbar big"><i style={{ width: `${l.pct}%` }} /></i>
          <p className="small muted" style={{ margin: "6px 0 0" }}>{founder ? "דרגה מיוחדת למי שבנה את הסטודיו. מעל כל הדרקונים." : l.next ? `עוד ${l.next.left} ${l.next.left === 1 ? "כרטיס" : "כרטיסים"} עד ${l.next.name}` : "הגעת לדרגה הגבוהה ביותר. אגדה!"}</p>
        </div>
      </div>
      <div className="lvstarbox">
        <Stars n={s.stars} size={30} all />
        <div><b>כוכבי שיתוף</b>
          <p className="small muted" style={{ margin: 0 }}>{s.stars === 0 ? "שתפו כרטיס לספרייה וקבלו את הכוכב הראשון." : s.nextAt ? `שיתפת ${s.shares} ${s.shares === 1 ? "כרטיס" : "כרטיסים"} לספרייה. עוד ${s.left} לכוכב הבא.` : `שיתפת ${s.shares} כרטיסים לספרייה. כל הכוכבים שלך!`}</p>
          <p className="small muted" style={{ margin: 0 }}>כוכב אחד על שיתוף ראשון, שניים מ-5 שיתופים, שלושה מ-10.</p></div>
      </div>
      <ol className="lvladder">
        {LEVELS.map((x, i) => (
          <li key={x.icon} className={i < l.index ? "past" : i === l.index ? "now" : "future"}>
            <Ico n={x.icon} size={34} /><span><b>{x.name}</b><small className="muted">{x.min === 0 ? "בהתחלה" : x.min === 1 ? "מהכרטיס הראשון" : `מ-${x.min} כרטיסים`}</small></span>
          </li>
        ))}
        {founder && <li className="now"><Ico n={FOUNDER.icon} size={34} /><span><b>{FOUNDER.name}</b><small className="muted">רק למנהלי האתר</small></span></li>}
      </ol>
      <p className="small muted">כל כרטיס שבונים כאן שווה נקודה, וכרטיס שמוסיפים מהספרייה חצי נקודה.</p>
    </div>
  );
}
