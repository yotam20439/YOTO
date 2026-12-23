"use client";
import { useEffect, useState } from "react";
import HoldButton from "./HoldButton";
import Ico from "./Ico";
import { ask } from "./Dialog";

type R = { id: string; text: string; votes: number; voted: boolean; mine: boolean; by: string; done: { id: string; title: string } | null; at: number };
type E = { id: string; title: string; hidden?: boolean };

/** 📝 Requests: "missing a card of…", "me too", and "I have it" with a library card. */
export default function Requests({ entries, admin }: { entries: E[]; admin: boolean }) {
  const [list, setList] = useState<R[] | null>(null);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [open, setOpen] = useState(false);
  const load = () => fetch("/api/library/requests").then((r) => r.json()).then((d) => setList(d.requests || [])).catch(() => setList([]));
  useEffect(() => { load(); if (location.hash === "#requests") setOpen(true); }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    const r = await fetch("/api/library/requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "לא הצלחתי לשמור");
    setText(""); load();
  }
  async function vote(r: R) {
    setList((l) => (l || []).map((x) => (x.id === r.id ? { ...x, voted: !r.voted, votes: x.votes + (r.voted ? -1 : 1) } : x)));
    await fetch(`/api/library/requests/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vote: !r.voted }) });
  }
  async function fulfil(r: R) {
    if (!pick) return;
    const res = await fetch(`/api/library/requests/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entryId: pick }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setErr(d.error || "לא הצלחתי לשמור");
    setPicking(null); setPick(""); load();
  }
  async function remove(r: R, held = false) {
    if (!held && !await ask("למחוק את הבקשה?", { ok: "מחיקה", danger: true })) return;
    await fetch(`/api/library/requests/${r.id}`, { method: "DELETE" }); load();
  }
  const openCount = (list || []).filter((r) => !r.done).length;
  const shelf = entries.filter((e) => !e.hidden);
  return (
    <div className="panel requests" id="requests">
      <button className="reqhead" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b><Ico n="memo" />בקשות מהקהילה</b>
        <span className="muted small">{list === null ? "" : openCount ? `${openCount} מחכות לכרטיס` : "חסר לכם כרטיס? בקשו אותו"}</span>
        <span className="chev">{open ? "▲" : "▼"}</span>
      </button>
      {open && <>
        <form className="reqform" onSubmit={add}>
          <input type="text" aria-label="איזה כרטיס חסר לכם?" value={text} onChange={(e) => setText(e.target.value)} placeholder="חסר לי כרטיס של… למשל: שירים של נעמי שמר" maxLength={140} />
          <button className="btn primary" disabled={busy || text.trim().length < 3}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "לבקש"}</button>
        </form>
        <p className="muted small" style={{ margin: "4px 0 10px" }}>מישהו שיש לו את התוכן יוצר כרטיס, משתף אותו בספרייה ומסמן כאן "יש לי". כל מי שביקש יקבל התראה.</p>
        {err && <div className="err small" role="alert">{err}</div>}
        {list === null ? <span className="spin" role="img" aria-label="טוען" /> : !list.length ? <p className="muted small">עוד אין בקשות. תהיו הראשונים!</p> : (
          <ul className="reqlist">
            {list.map((r) => (
              <li key={r.id} className={r.done ? "done" : ""}>
                <div className="t"><b dir="auto" translate="no">{r.text}</b><span className="muted small">{r.by ? `ביקש/ה ${r.by}` : ""}</span>
                  {r.done && <a className="small" href={`/c/${r.done.id}`}><Ico n="check" />יש כרטיס: {r.done.title} ←</a>}
                </div>
                <div className="a">
                  {!r.done && <button className={`chipbtn${r.voted ? " on" : ""}`} onClick={() => vote(r)} title="גם אני רוצה"><Ico n="hand" />{r.votes}</button>}
                  {!r.done && shelf.length > 0 && <button className="chipbtn" onClick={() => { setPicking(picking === r.id ? null : r.id); setPick(""); }}><Ico n="bulb" />יש לי</button>}
                  {(r.mine || admin) && <HoldButton className="chipbtn" label="החזיקו למחיקת הבקשה" onTap={() => remove(r)} onDone={() => remove(r, true)}><Ico n="trash" /></HoldButton>}
                </div>
                {picking === r.id && (
                  <div className="pickrow">
                    <select aria-label="כרטיס מהספרייה" value={pick} onChange={(e) => setPick(e.target.value)}>
                      <option value="">בחרו את הכרטיס מהספרייה…</option>
                      {shelf.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                    </select>
                    <button className="btn primary sm" disabled={!pick} onClick={() => fulfil(r)}>זה הכרטיס</button>
                    <span className="muted small">הכרטיס עוד לא בספרייה? צרו אותו ושתפו קודם (בעמוד העריכה: "🌍 שיתוף בספרייה").</span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </>}
    </div>
  );
}
