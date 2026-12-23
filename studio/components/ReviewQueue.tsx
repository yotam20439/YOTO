"use client";
import { useState } from "react";
import Ico from "./Ico";
import MessageBox from "./MessageBox";
import BlockBtn from "./BlockBtn";
import { ask, tell, askChoice } from "./Dialog";
import { REJECT_REASONS } from "@/lib/review-reasons";
import type { PendingRow, SuspectRow } from "@/lib/review";

const when = (d: number) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const LV: Record<string, string> = { high: "חשד גבוה", medium: "חשד בינוני", low: "חשד נמוך" };
const Flags = ({ flags }: { flags: { rule: string; level: string; detail: string }[] }) => (
  <ul className="small replist">
    {flags.map((f) => <li key={f.rule}><span className={`pill ${f.level === "high" ? "bad" : f.level === "medium" ? "run" : ""}`}>{LV[f.level] || f.level}</span> <span dir="auto">{f.detail}</span></li>)}
  </ul>
);

/** Admin: library cards waiting for approval (the same decision as in the library). */
export function PendingQueue({ rows }: { rows: PendingRow[] }) {
  const [list, setList] = useState(rows);
  async function review(e: PendingRow, approve: boolean) {
    let why: { id: string; note: string } | null = null;
    if (!approve) {
      why = await askChoice(`לא לאשר את "${e.title}"? הכרטיס לא ייכנס לספרייה, ומי ששיתף אותו יקבל הודעה עם הסיבה. אצלו הכרטיס ממשיך לעבוד כרגיל.\n\nלמה?`,
        REJECT_REASONS.map(({ id, label }) => ({ id, label })), { ok: "לא לאשר", danger: true, other: "other" });
      if (!why) return;
    }
    const r = await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve, reason: why?.id, note: why?.note }) });
    if (r.ok || r.status === 409) setList((l) => l.filter((x) => x.id !== e.id));
    if (!r.ok) tell((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  if (!list.length) return <p className="muted small"><Ico n="check" />אין כרטיסים שמחכים לאישור.</p>;
  return (
    <div className="repq">
      {list.map((e) => (
        <div key={e.id} className="repcard">
          <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
            <img src={`/api/img/library/${e.id}`} alt={`כריכה: ${e.title}`} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <b dir="auto"><a href={`/library#${e.id}`} target="_blank">{e.title}</a></b>
              <div className="small muted">
                שיתף/ה: <a href={`/admin/users/${e.owner}`}>{e.owner_name || "?"}</a> · {when(e.created)} · {`${e.tracks.length} רצועות`}
                {e.flags.length > 0 && <span className="pill bad" style={{ marginInlineStart: 6 }}><Ico n="warn" />חשוד בזכויות יוצרים</span>}
              </div>
              {e.about && <p className="small muted" dir="auto" style={{ margin: "4px 0 0" }}>{e.about}</p>}
            </div>
          </div>
          {e.flags.length > 0 && <Flags flags={e.flags} />}
          <details className="small" style={{ margin: "6px 0" }}>
            <summary className="muted" style={{ cursor: "pointer" }}>הרצועות</summary>
            <ol style={{ margin: "4px 0", paddingInlineStart: 28 }}>{e.tracks.slice(0, 40).map((t, i) => <li key={i}><bdi>{t.title}</bdi></li>)}</ol>
            {e.tracks.length > 40 && <div className="muted">ועוד {e.tracks.length - 40} רצועות</div>}
          </details>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            <button className="btn primary small" onClick={() => review(e, true)}><Ico n="check" />אישור לספרייה</button>
            <button className="btn ghost small" onClick={() => review(e, false)}>לא לאשר</button>
            {!e.owner_blocked ? <BlockBtn id={e.owner} name={e.owner_name || ""} blocked={false} /> : <span className="pill bad">היוצר/ת חסום/ה</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

const LIB: Record<SuspectRow["library"], string> = { none: "לא שותף בספרייה", shown: "מוצג בספרייה", hidden: "מוסתר מהספרייה", pending: "מחכה לאישור בספרייה" };

/** Admin: cards the copyright look flagged, with what to do about them. */
export function SuspectQueue({ rows, lastScan }: { rows: SuspectRow[]; lastScan: number }) {
  const [list, setList] = useState(rows);
  const [warn, setWarn] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const post = (body: any) => fetch("/api/admin/rights", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  async function fine(c: SuspectRow) {
    const r = await post({ cardId: c.cardId, ok: true });
    if (r.ok) setList((l) => l.filter((x) => x.cardId !== c.cardId)); else tell((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  async function unlist(c: SuspectRow) {
    if (!c.libId || !await ask(`להוריד את "${c.title}" מהספרייה? אצל מי שיצר אותו הכרטיס ממשיך לעבוד.`, { ok: "להוריד", danger: true })) return;
    const r = await fetch("/api/admin/reports", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entryId: c.libId, action: "remove" }) });
    if (r.ok) setList((l) => l.map((x) => (x.cardId === c.cardId ? { ...x, library: "hidden" } : x))); else tell((await r.json().catch(() => ({}))).error || "משהו השתבש");
  }
  async function scan() {
    setBusy(true);
    const r = await post({ scan: true });
    setBusy(false);
    if (r.ok) location.reload(); else tell("הסריקה לא הצליחה");
  }
  return (
    <>
      <p className="small muted row" style={{ gap: 8, flexWrap: "wrap" }}>
        <span>{lastScan ? `סריקה אחרונה: ${when(lastScan)}` : "עוד לא הייתה סריקה"}</span>
        <button className="btn ghost small" onClick={scan} disabled={busy}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="search" />לסרוק עכשיו</>}</button>
        <a href="/admin/cards?suspect=1">כל החשודים בעמוד כל הכרטיסים</a>
      </p>
      {!list.length ? <p className="muted small"><Ico n="check" />אין כרטיסים חשודים שמחכים לבדיקה.</p> : (
        <div className="repq">
          {list.map((c) => (
            <div key={c.cardId} className="repcard">
              <div className="row" style={{ gap: 10, alignItems: "flex-start" }}>
                {c.libId ? <img src={`/api/img/library/${c.libId}`} alt={`כריכה: ${c.title}`} /> : <span className="repnoimg"><Ico n="warn" /></span>}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b dir="auto">{c.libId && c.library !== "hidden" ? <a href={`/library#${c.libId}`} target="_blank">{c.title}</a> : c.title}</b>
                  <div className="small muted">
                    יצר/ה: <a href={`/admin/users/${c.owner}`}>{c.owner_name || "?"}</a> · {when(c.created)}
                    <span className={`pill ${c.library === "shown" ? "bad" : ""}`} style={{ marginInlineStart: 6 }}>{LIB[c.library]}</span>
                  </div>
                </div>
              </div>
              <Flags flags={c.flags} />
              <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
                <button className="btn ghost small" onClick={() => fine(c)}><Ico n="check" />תקין, לא לסמן שוב</button>
                {c.libId && c.library === "shown" && <button className="btn ghost small" onClick={() => unlist(c)}><Ico n="trash" />להוריד מהספרייה</button>}
                <button className="btn primary small" onClick={() => setWarn(warn === c.cardId ? null : c.cardId)}><Ico n="warn" />לשלוח אזהרה</button>
                {!c.owner_blocked ? <BlockBtn id={c.owner} name={c.owner_name || ""} blocked={false} /> : <span className="pill bad">היוצר/ת חסום/ה</span>}
              </div>
              {warn === c.cardId && <MessageBox userId={c.owner} name={c.owner_name || ""} entryId={c.libId || undefined} entryTitle={c.title} onSent={() => setWarn(null)} />}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
