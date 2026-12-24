import { cpuSummary } from "@/lib/cpu";
import { railwayUsage, INCLUDED } from "@/lib/railway";
import Ico from "./Ico";
import Tip from "./Tip";

const usd = (v: number) => (v > 0 && v < 0.01 ? "<$0.01" : `$${v.toFixed(2)}`);
const dm = (iso: string) => { const [, m, d] = iso.slice(0, 10).split("-"); return `${Number(d)}.${Number(m)}`; };
const fmtMs = (ms: number) => { const m = Math.round(ms / 60_000); return m < 1 ? "פחות מדקה" : m === 1 ? "דקה" : `${m} דק'`; };

const SERVICE_LABEL: Record<string, string> = { web: "האתר", Postgres: "מסד הנתונים" };
const RES_LABEL: Record<string, [string, string]> = {
  MEMORY_USAGE_GB: ["זיכרון", "memo"], CPU_USAGE: ["מעבד", "bolt"], NETWORK_TX_GB: ["תעבורה יוצאת", "send"],
  DISK_USAGE_GB: ["דיסק", "save"], BACKUP_USAGE_GB: ["גיבויים", "folder"],
};

function Bars({ rows, total }: { rows: [string, number, string?][]; total: number }) {
  return (
    <div className="pollres">
      {rows.map(([label, v, icon]) => {
        const pc = total ? Math.round((v / total) * 100) : 0;
        return <div key={label}><div className="row between rwrow"><span>{icon && <Ico n={icon} />}{label}</span><span><b>{pc}%</b> <span className="muted small">{usd(v)}</span></span></div>
          <div className="bar"><i style={{ width: `${Math.min(100, pc)}%` }} /></div></div>;
      })}
    </div>
  );
}

/**
 * Admin: what the site costs on Railway this billing period (Railway's own usage numbers, lib/railway.ts), the
 * forecast against the $5 the Hobby plan includes, which service and which resource it goes to, and per day.
 * Without a Railway token it shows what the server measures about itself and how to connect.
 */
export default async function CpuPanel() {
  const r = await railwayUsage();
  const rssMb = Math.round(process.memoryUsage().rss / 1024 / 1024);
  return (
    <div className="panel" id="cpu">
      <h3 style={{ marginTop: 0 }}><Ico n="cloud" />השימוש ב-Railway{" "}
        <Tip text="כמה האתר ומסד הנתונים עולים ב-Railway בתקופת החיוב הנוכחית, לפי הנתונים של Railway עצמה (מתעדכן פעם בשעה, במחירון של Railway). תוכנית Hobby כוללת $5 שימוש בחודש, ומה שנכנס בהם לא עולה יותר. הצבע: ירוק עד 75%, צהוב עד 100%, ואז אדום." /></h3>
      {!r.ok ? await (async () => {
        const s = await cpuSummary(1);
        return (
          <div>
            {r.reason === "no_token"
              ? <p className="small rwnote"><Ico n="key" />כדי לראות כאן את הנתונים של Railway, צריך להוסיף לשירות <code>railway-usage</code> ב-Railway (לא לשירות web) משתנה בשם <code>RAILWAY_API_TOKEN</code> עם מפתח פרויקט (Project Token). האתר עצמו לא מחזיק מפתח של Railway.</p>
              : r.reason === "waiting"
                ? <p className="small rwnote"><Ico n="hourglass" />הנתונים של Railway יגיעו בקרוב: השירות <code>railway-usage</code> מעדכן אותם פעם בשעה.</p>
                : <p className="small rwnote"><Ico n="warn" />{`לא הצלחתי לקרוא את הנתונים מ-Railway: ${r.error || ""}`}</p>}
            <div className="kpis">
              <div className="kpi c2"><b>{rssMb}MB</b><span>זיכרון עכשיו</span><small>מדידה של השרת</small></div>
              <div className="kpi c1"><b>{fmtMs(s.byDay.at(-1)?.[1] || 0)}</b><span>מעבד היום</span><small>מדידה של השרת</small></div>
            </div>
          </div>
        );
      })() : (() => {
        const p = Math.round((r.forecast / INCLUDED) * 100);
        const today = r.days.at(-1)?.dollars || 0;
        const maxDay = Math.max(0.0001, ...r.days.map((d) => d.dollars));
        return <>
          <div className="kpis">
            <div className={`kpi ${p >= 100 ? "c4" : p >= 75 ? "c3" : "c2"}`}><b>{p}%</b><span>צפי לחודש</span>
              <small>{`${usd(r.forecast)} מתוך $${INCLUDED}`}</small><i className="meter"><i style={{ width: `${Math.min(100, p)}%` }} /></i></div>
            <div className="kpi c1"><b>{usd(r.spent)}</b><span>עד עכשיו</span><small>{`${dm(r.period.start)} עד ${dm(r.period.end)}`}</small></div>
            <div className="kpi c3"><b>{usd(today)}</b><span>היום</span><small>{`זיכרון: ${rssMb}MB`}</small></div>
          </div>
          {p < 100 && <p className="small rwnote"><Ico n="check" />{`בקצב הזה הכול נכנס ב-$${INCLUDED} של התוכנית, בלי חיוב נוסף.`}</p>}
          <div className="rwgrid">
            <div><p className="small rwh"><b>לפי שירות</b></p>
              <Bars total={r.spent} rows={r.services.filter((x) => x.dollars >= 0.005).map((x) => [SERVICE_LABEL[x.name] || x.name, x.dollars])} /></div>
            <div><p className="small rwh"><b>על מה משלמים</b></p>
              <Bars total={r.spent} rows={r.resources.filter((x) => x.dollars >= 0.005).map((x) => [RES_LABEL[x.key]?.[0] || x.key, x.dollars, RES_LABEL[x.key]?.[1]])} /></div>
          </div>
          <p className="small rwh"><b>לפי יום</b></p>
          <div className="cpudays">{r.days.map((d) => <i key={d.day} title={`${dm(d.day)}: ${usd(d.dollars)}`} style={{ height: `${Math.max(4, Math.round((d.dollars / maxDay) * 60))}px` }} />)}</div>
        </>;
      })()}
      <p style={{ margin: "12px 0 0" }}><a className="btn ghost small" href={`https://railway.com/project/${process.env.RAILWAY_PROJECT_ID || ""}`} target="_blank" rel="noreferrer noopener"><Ico n="link" />הפרויקט ב-Railway</a></p>
    </div>
  );
}
