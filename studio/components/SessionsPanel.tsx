import { sessionStats } from "@/lib/sessions";
import Ico from "./Ico";
import Tip from "./Tip";

const dur = (min: number) => min < 1 ? `${Math.round(min * 60)} שניות` : min < 60 ? `${min.toFixed(1)} דקות` : `${(min / 60).toFixed(1)} שעות`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Admin: how long people stay on the site and how many pages they see, over the last 7 days. */
export default async function SessionsPanel() {
  const s = await sessionStats(7);
  const maxDay = Math.max(1, ...s.byDay.map(([, n]) => n));
  return (
    <div className="panel" id="sessions">
      <h3 style={{ marginTop: 0 }}><Ico n="hourglass" />זמן שהייה באתר (7 ימים){" "}
        <Tip text="ביקור (סשן) נמשך כל עוד יש פעילות באתר: מעבר בין עמודים, והוא נגמר כשסוגרים את הלשונית או עוברים ממנה. מעבר לעמוד אחרי יותר מ-30 דקות בלי פעילות, הביקור הבא נספר כחדש. הביקורים שלך לא נספרים. ביקורים מלפני 11.12 שוחזרו מכניסות לעמודים בלבד, אז משכם נספר עד העמוד האחרון שנפתח וקצר מעט מהמציאות." /></h3>
      {!s.sessions ? <p className="muted small">המדידה מתחילה עכשיו. הנתונים הראשונים יופיעו אחרי הביקורים הבאים באתר.</p> : <>
        <div className="kpis">
          <div className="kpi c1"><b>{dur(s.avgMin)}</b><span>זמן ממוצע לביקור</span><small>חציון: {dur(s.medianMin)}</small></div>
          <div className="kpi c2"><b>{s.avgPages.toFixed(1)}</b><span>עמודים בממוצע לביקור</span></div>
          <div className="kpi c3"><b>{s.sessions}</b><span>ביקורים</span><small>{s.visitors} גולשים שונים</small></div>
          <div className="kpi c4"><b>{pct(s.bounce)}</b><span>עזבו מיד</span><small>עמוד אחד ופחות מדקה</small></div>
        </div>
        <p className="small" style={{ margin: "10px 0 4px" }}>
          <Ico n="phone" />טלפון: {s.phone.n} ביקורים, {dur(s.phone.avgMin)} בממוצע · <Ico n="laptop" />מחשב: {s.computer.n} ביקורים, {dur(s.computer.avgMin)} בממוצע
        </p>
        <p className="small" style={{ margin: "10px 0 4px" }}><b>ביקורים לפי יום</b>:</p>
        <div className="cpudays">{s.byDay.map(([d, n, m]) => <i key={d} title={`${d.split("-").reverse().join(".")}: ${n} ביקורים, ${dur(m)} בממוצע`} style={{ height: `${Math.max(4, Math.round((n / maxDay) * 60))}px` }} />)}</div>
        {s.since && <p className="small muted" style={{ margin: "8px 0 0" }}>נמדד מ-{s.since.split("-").reverse().join(".")}.</p>}
      </>}
    </div>
  );
}
