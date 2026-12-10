import { cpuSummary, PART_LABEL } from "@/lib/cpu";
import { one } from "@/lib/db";
import Ico from "./Ico";
import Tip from "./Tip";

const hrs = (ms: number) => ms / 3_600_000;
const fmt = (ms: number) => { const h = hrs(ms); if (h >= 1) return `${h.toFixed(1)} שעות`; const m = Math.round(ms / 60_000); return m < 1 ? "פחות מדקה" : m === 1 ? "דקה אחת" : `${m} דקות`; };

/**
 * Admin: how much of Vercel's CPU allowance the site uses (the site's own measurement), what uses it, and a link to
 * Vercel's official usage page. The allowance is settings 'vercel_cpu_hours' (4 on the free plan; on Pro the first
 * hours are covered by the monthly credit too).
 */
export default async function CpuPanel() {
  const s = await cpuSummary(30);
  const quotaH = Number((await one("select v from settings where k='vercel_cpu_hours'").catch(() => null))?.v || 4);
  const days = Math.max(1, s.byDay.length);
  const perDay = s.total / days;
  const month = perDay * 30;
  const p = Math.round((hrs(month) / quotaH) * 100);
  const maxDay = Math.max(1, ...s.byDay.map(([, ms]) => ms));
  return (
    <div className="panel" id="cpu">
      <h3 style={{ marginTop: 0 }}><Ico n="sliders" />ניצול המעבד ב-Vercel{" "}
        <Tip text="זמן המעבד שהשרתים של האתר משתמשים בו (מה ש-Vercel מחייבת כ-Fluid Active CPU), לפי מדידה של האתר עצמו. המספר הרשמי שקובע הוא זה שבעמוד השימוש של Vercel; כאן רואים בעיקר מה צורך את הזמן ולאן זה הולך." /></h3>
      {!s.first ? <p className="muted small">המדידה מתחילה עכשיו. הנתונים הראשונים יופיעו אחרי כמה דקות של פעילות באתר.</p> : <>
        <div className="kpis">
          <div className={`kpi ${p >= 100 ? "c4" : p >= 75 ? "c3" : "c2"}`}><b>{p}%</b><span>צפי לחודש מתוך {quotaH} שעות</span>
            <small>{fmt(month)} בחודש בקצב הנוכחי</small><i className="meter"><i style={{ width: `${Math.min(100, p)}%` }} /></i></div>
          <div className="kpi c1"><b>{fmt(perDay)}</b><span>בממוצע ליום</span><small>נמדד מ-{s.first.split("-").reverse().join(".")} ({days} ימים)</small></div>
          <div className="kpi c3"><b>{fmt(s.byDay.at(-1)?.[1] || 0)}</b><span>היום</span></div>
        </div>
        <p className="small" style={{ margin: "10px 0 4px" }}><b>מה צורך את הזמן</b> (30 ימים):</p>
        <div className="pollres">
          {s.byPart.map(([part, ms]) => {
            const pc = s.total ? Math.round((ms / s.total) * 100) : 0;
            return <div key={part}><div className="row between"><span>{PART_LABEL[part] || part}</span><span><b>{pc}%</b> <span className="muted small">({fmt(ms)})</span></span></div>
              <div className="bar"><i style={{ width: `${Math.min(100, pc)}%` }} /></div></div>;
          })}
          {(() => { const rest = s.total - s.byPart.reduce((a, [, ms]) => a + ms, 0); const pc = s.total ? Math.round((rest / s.total) * 100) : 0;
            return rest > 0 ? <div><div className="row between"><span>עמודים ופעולות של משתמשים</span><span><b>{pc}%</b> <span className="muted small">({fmt(rest)})</span></span></div>
              <div className="bar"><i style={{ width: `${Math.min(100, pc)}%` }} /></div></div> : null; })()}
        </div>
        <p className="small" style={{ margin: "12px 0 4px" }}><b>לפי יום</b>:</p>
        <div className="cpudays">{s.byDay.map(([d, ms]) => <i key={d} title={`${d.split("-").reverse().join(".")}: ${fmt(ms)}`} style={{ height: `${Math.max(4, Math.round((ms / maxDay) * 60))}px` }} />)}</div>
      </>}
      <p style={{ margin: "12px 0 0" }}><a className="btn ghost small" href="https://vercel.com/vizfluence/~/usage" target="_blank" rel="noreferrer noopener"><Ico n="link" />הנתונים הרשמיים ב-Vercel</a></p>
    </div>
  );
}
