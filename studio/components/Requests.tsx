"use client";
import { useEffect, useState } from "react";
import HoldButton from "./HoldButton";
import Ico from "./Ico";
import { ask } from "./Dialog";

type R = { id: string; text: string; votes: number; voted: boolean; mine: boolean; by: string; done: { id: string; title: string } | null; sentPrivately?: boolean; at: number };
type Mine = { id: string; title: string; tracks: number; own: boolean };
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
  // "send it directly": one of my own cards goes only to the people who asked, not to the public library
  const [mineCards, setMineCards] = useState<Mine[] | null>(null);
  const [gift, setGift] = useState("");
  const [own, setOwn] = useState(false);
  const [sent, setSent] = useState<Record<string, number>>({});
  const loadMine = () => { if (mineCards === null) fetch("/api/gifts/cards").then((r) => r.json()).then((d) => setMineCards(d.cards || [])).catch(() => setMineCards([])); };
  const load = () => fetch("/api/library/requests").then((r) => r.json()).then((d) => setList(d.requests || [])).catch(() => setList([]));
  useEffect(() => {
    load();
    if (location.hash === "#requests") setOpen(true);
    // from the home page card: "I have it" on one request opens its send panel
    const m = location.hash.match(/^#req-(.+)$/);
    if (m) { setOpen(true); setPicking(decodeURIComponent(m[1])); loadMine(); setTimeout(() => document.getElementById("requests")?.scrollIntoView({ block: "start" }), 300); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
  async function sendDirect(r: R) {
    if (!gift) return;
    setErr(""); setBusy(true);
    const res = await fetch(`/api/library/requests/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ giftCard: gift, own }) });
    const d = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return setErr(d.error || "לא הצלחתי לשלוח");
    setSent((m) => ({ ...m, [r.id]: d.sent || 0 })); setPicking(null); setGift(""); setOwn(false); load();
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
        <p className="muted small" style={{ margin: "4px 0 10px" }}>יש לכם את הכרטיס? לחצו "יש לי" ושלחו אותו ישירות למי שביקש, בלי לפרסם אותו בספרייה, או סמנו כרטיס שכבר בספרייה. כל מי שביקש יקבל התראה.</p>
        {err && <div className="err small" role="alert">{err}</div>}
        {list === null ? <span className="spin" role="img" aria-label="טוען" /> : !list.length ? <p className="muted small">עוד אין בקשות. תהיו הראשונים!</p> : (
          <ul className="reqlist">
            {list.map((r) => (
              <li key={r.id} className={r.done ? "done" : ""}>
                <div className="t"><b dir="auto" translate="no">{r.text}</b><span className="muted small">{r.by ? `ביקש/ה ${r.by}` : ""}</span>
                  {!r.done && r.sentPrivately && <span className="small"><Ico n="check" />{sent[r.id] !== undefined ? `נשלח ישירות ל-${sent[r.id]} שביקשו. תודה!` : "מישהו כבר שלח כרטיס ישירות למי שביקש"}</span>}
                  {r.done && <a className="small" href={`/c/${r.done.id}`}><Ico n="check" />יש כרטיס: {r.done.title} ←</a>}
                </div>
                <div className="a">
                  {!r.done && <button className={`chipbtn${r.voted ? " on" : ""}`} onClick={() => vote(r)} title="גם אני רוצה"><Ico n="hand" />{r.votes}</button>}
                  {!r.done && !r.mine && <button className="chipbtn" aria-expanded={picking === r.id} onClick={() => { setPicking(picking === r.id ? null : r.id); setPick(""); setGift(""); setOwn(false); loadMine(); }}><Ico n="bulb" />יש לי</button>}
                  {(r.mine || admin) && <HoldButton className="chipbtn" label="החזיקו למחיקת הבקשה" onTap={() => remove(r)} onDone={() => remove(r, true)}><Ico n="trash" /></HoldButton>}
                </div>
                {picking === r.id && (
                  <div className="pickrow" style={{ flexDirection: "column", alignItems: "stretch", gap: 10 }}>
                    <div>
                      <b className="small">שליחה ישירה, בלי הספרייה הציבורית</b>
                      <p className="muted small" style={{ margin: "2px 0 6px" }}>בחרו כרטיס שיצרתם בחשבון שלכם. הוא יישלח רק למי שביקש ולמי שהצטרף לבקשה, וכל אחד יחליט אם להוסיף אותו לחשבון שלו.</p>
                      {mineCards === null ? <span className="spin" role="img" aria-label="טוען" /> : !mineCards.length ? <p className="muted small">אין לכם כרטיס שאפשר לשלוח: שולחים רק כרטיס גמור שיצרתם באתר בעצמכם (לא כרטיס מהספרייה, לא כרטיס שיובא מ-Yoto ולא כרטיס עם יוטיוב).</p> : <>
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                          <select aria-label="הכרטיס שלי לשליחה" value={gift} onChange={(e) => { setGift(e.target.value); setOwn(false); }}>
                            <option value="">בחרו כרטיס מהחשבון שלכם…</option>
                            {mineCards.map((c) => <option key={c.id} value={c.id}>{c.title} ({c.tracks} רצועות)</option>)}
                          </select>
                          <button className="btn primary sm" disabled={!gift || busy || (!!mineCards.find((c) => c.id === gift)?.own && !own)} onClick={() => sendDirect(r)}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "לשלוח להם"}</button>
                        </div>
                        {!!mineCards.find((c) => c.id === gift)?.own && <label className="small" style={{ display: "flex", gap: 6, marginTop: 6 }}><input type="checkbox" checked={own} onChange={(e) => setOwn(e.target.checked)} />בכרטיס יש הקלטות או קבצים שהעליתי: הם שלי, או שיש לי רשות לשתף אותם</label>}
                        <p className="muted small" style={{ margin: "6px 0 0" }}>שולחים רק תוכן שמותר לכם לשתף. הם יקבלו עותק ששמור אצלם; הכרטיס שלכם לא משתנה.</p>
                      </>}
                    </div>
                    {shelf.length > 0 && <div>
                      <b className="small">או: הכרטיס כבר בספרייה</b>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                        <select aria-label="כרטיס מהספרייה" value={pick} onChange={(e) => setPick(e.target.value)}>
                          <option value="">בחרו את הכרטיס מהספרייה…</option>
                          {shelf.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                        </select>
                        <button className="btn ghost sm" disabled={!pick} onClick={() => fulfil(r)}>זה הכרטיס</button>
                      </div>
                    </div>}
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
