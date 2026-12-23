"use client";
import { useState } from "react";
import Ico from "./Ico";
import MessageBox from "./MessageBox";
import BlockBtn from "./BlockBtn";
import { ask, tell } from "./Dialog";

type Rep = { name: string | null; id: string; reason: string | null; at: string };
type Row = { id: string; title: string; owner: string; owner_name: string | null; owner_blocked: boolean; hidden: boolean; warnings: number; reports: Rep[] };
const when = (d: string) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Admin: reported library cards waiting for a decision. */
export default function ReportQueue({ rows }: { rows: Row[] }) {
  const [list, setList] = useState(rows);
  const [warn, setWarn] = useState<string | null>(null);
  const drop = (id: string) => setList((l) => l.filter((x) => x.id !== id));
  async function act(id: string, action: "ok" | "remove") {
    if (action === "remove" && !await ask("להוריד את הכרטיס מהספרייה?")) return;
    const r = await fetch("/api/admin/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entryId: id, action }) });
    if (r.ok) drop(id); else tell((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  if (!list.length) return <p className="muted small"><Ico n="check" />אין דיווחים שמחכים לבדיקה.</p>;
  return (
    <div className="repq">
      {list.map((e) => (
        <div key={e.id} className="repcard">
          <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
            <img src={`/api/img/library/${e.id}`} alt={`כריכה: ${e.title}`} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b dir="auto"><a href={`/c/${e.id}`} target="_blank">{e.title}</a></b>
              <div className="small muted">
                שיתף/ה: <a href={`/admin/users/${e.owner}`}>{e.owner_name || "?"}</a>
                {e.warnings > 0 && <span className="pill bad" style={{ marginInlineStart: 6 }}>{`${e.warnings} אזהרות קודמות`}</span>}
                {e.hidden ? <span className="pill" style={{ marginInlineStart: 6 }}>מוסתר כרגע</span> : <span className="pill ok" style={{ marginInlineStart: 6 }}>מוצג בספרייה</span>}
              </div>
            </div>
          </div>
          <ul className="small replist">
            {e.reports.map((r, i) => <li key={i}><Ico n="flag" /><a href={`/admin/users/${r.id}`}>{r.name || "?"}</a> · <span className="muted">{when(r.at)}</span>{r.reason ? <> · <span dir="auto">{r.reason}</span></> : <span className="muted"> · בלי פירוט</span>}</li>)}
          </ul>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <button className="btn ghost small" onClick={() => act(e.id, "ok")}><Ico n="check" />תקין, להחזיר לספרייה</button>
            <button className="btn ghost small" onClick={() => act(e.id, "remove")}><Ico n="trash" />להוריד מהספרייה</button>
            <button className="btn primary small" onClick={() => setWarn(warn === e.id ? null : e.id)}><Ico n="warn" />להוריד ולשלוח אזהרה</button>
            {!e.owner_blocked ? <BlockBtn id={e.owner} name={e.owner_name || ""} blocked={false} /> : <span className="pill bad">היוצר/ת חסום/ה</span>}
          </div>
          {warn === e.id && <MessageBox userId={e.owner} name={e.owner_name || ""} entryId={e.id} entryTitle={e.title} onSent={() => setTimeout(() => drop(e.id), 2500)} />}
        </div>
      ))}
    </div>
  );
}
