"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { ask } from "./Dialog";

export const ST: Record<string, string> = { yes: "משתתף/ת", invited: "מחכה לתשובה", no: "לא רצה", out: "הוצא/ה מהבדיקה" };
const FACE: Record<number, [string, string]> = { 3: ["party", "מעולה"], 2: ["check", "בסדר"], 1: ["sad", "לא משהו"] };
const PLACE: Record<string, string> = { phone: "טלפון", computer: "מחשב", yoto: "נגן יוטו" };
const day = (t: string | null) => (t ? new Date(t).toLocaleString("he-IL", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const send = async (b: any) => {
  const r = await fetch("/api/admin/radio-testers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }), d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "משהו השתבש");
  return d;
};

/** Admin, on a user's page: invite this person to try the radio, or take them out. */
export function RadioInviteBox({ userId, name, status, text }: { userId: string; name: string; status: string | null; text: string }) {
  const [st, setSt] = useState(status), [t, setT] = useState(text), [msg, setMsg] = useState("");
  const run = async (f: () => Promise<string>, next: string | null) => { setMsg(""); try { const m = await f(); setSt(next); setMsg(m); } catch (e: any) { setMsg(e.message); } };
  return <>
    {st && <p className="small"><b>{ST[st]}</b></p>}
    {st === "yes" || st === "invited"
      ? <button className="btn ghost small" onClick={async () => await ask(`להוציא את ${name} מבדיקת הרדיו?`) && run(async () => { await send({ remove: userId }); return "הוצא/ה מהבדיקה"; }, st === "yes" ? "out" : null)}><Ico n="x" />{st === "yes" ? "להוציא מהבדיקה" : "ביטול ההזמנה"}</button>
      : <details><summary className="small"><b>להזמין לנסות את הרדיו</b></summary>
        <textarea aria-label="נוסח ההזמנה" rows={4} dir="auto" maxLength={600} value={t} onChange={(e) => setT(e.target.value)} />
        <button className="btn primary small" onClick={async () => await ask(`לשלוח ל${name} הזמנה לנסות את הרדיו? ההזמנה נשלחת מיד.`, { ok: "לשלוח" }) && run(async () => { await send({ invite: true, userId, text: t }); return "ההזמנה נשלחה"; }, "invited")}><Ico n="send" />שליחת הזמנה</button>
      </details>}
    {msg && <p className="small" role="status"><b>{msg}</b></p>}
  </>;
}

const ago = (t: string) => {
  const h = Math.floor((Date.now() - new Date(t).getTime()) / 3_600_000);
  return h < 1 ? "בשעה האחרונה" : h < 24 ? `לפני ${h} שעות` : Math.floor(h / 24) === 1 ? "אתמול" : `לפני ${Math.floor(h / 24)} ימים`;
};

/** Admin: pick testers from the people who used the site lately, and send them all the invitation at once. */
function ActivePicker({ text, onSent }: { text: string; onSent: (msg: string) => void }) {
  const [days, setDays] = useState(30), [users, setUsers] = useState<any[] | null>(null), [pick, setPick] = useState<Set<string>>(new Set()), [find, setFind] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { setUsers(null); fetch(`/api/admin/radio-testers?active=${days}`).then((r) => r.json()).then((x) => setUsers(x.users || [])).catch(() => setUsers([])); }, [days]);
  const open = (x: any) => !x.status || x.status === "no" || x.status === "out";
  const f = find.trim().toLowerCase();
  const shown = (users || []).filter((x) => !f || `${x.name} ${x.email}`.toLowerCase().includes(f));
  const free = shown.filter(open);
  const chosen = (users || []).filter((x) => pick.has(x.id));
  const toggle = (id: string) => setPick((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const all = free.length > 0 && free.every((x) => pick.has(x.id));
  const go = async () => {
    const mails = chosen.filter((x) => x.mail).length;
    if (!(await ask(`לשלוח הזמנה ל-${chosen.length} משתמשים? כולם יקבלו חלון באתר${mails ? `, ו-${mails} מהם גם מייל` : ", אף אחד מהם לא הסכים לקבל מיילים"}. ההזמנה נשלחת מיד.`, { ok: "לשלוח" }))) return;
    setBusy(true);
    try {
      const { results } = await send({ invite: true, userIds: chosen.map((x) => x.id), text });
      const ok = results.filter((r: any) => !r.error), bad = results.filter((r: any) => r.error);
      setPick(new Set());
      onSent(`ההזמנה נשלחה ל-${ok.length} (${ok.filter((r: any) => r.mailed).length} גם במייל)${bad.length ? ` · לא נשלחה ל-${bad.length}: ${bad.map((r: any) => r.error).join(", ")}` : ""}`);
      setUsers(null); fetch(`/api/admin/radio-testers?active=${days}`).then((r) => r.json()).then((x) => setUsers(x.users || []));
    } catch (e: any) { onSent(e.message); }
    setBusy(false);
  };
  return <div className="rtusers">
    <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap", alignItems: "center" }}>
      <b className="small"><Ico n="user" /> משתמשים פעילים</b>
      <span className="rtdays" role="group" aria-label="פעילים ב...">
        {[7, 30, 90].map((n) => <button key={n} type="button" className={`btn small ${days === n ? "primary" : "ghost"}`} aria-pressed={days === n} onClick={() => { setDays(n); setPick(new Set()); }}>{`${n} ימים`}</button>)}
      </span>
      <input type="search" aria-label="חיפוש לפי שם או מייל" placeholder="חיפוש לפי שם או מייל" value={find} onChange={(e) => setFind(e.target.value)} style={{ flex: "1 1 160px", width: "auto" }} />
    </div>
    <p className="muted small">{`פעיל/ה = נכנס/ה לאתר מחובר/ת ב-${days} הימים האחרונים. `}<Ico n="mail" /> מקבל/ת מייל (הסכים/ה למיילים) · <Ico n="bell" /> התראות בטלפון. מי שכבר ברשימת הבודקים מסומנים, ואי אפשר לבחור אותם שוב.</p>
    {!users ? <p className="muted small">טוען…</p> : !shown.length ? <p className="muted small">אין משתמשים פעילים בתקופה הזאת.</p> : <>
      <label className="small rtall"><input type="checkbox" checked={all} disabled={!free.length} onChange={() => setPick((p) => { const n = new Set(p); free.forEach((x) => (all ? n.delete(x.id) : n.add(x.id))); return n; })} />{` בחירת כל ה-${free.length} שמוצגים`}</label>
      <div className="rtlist">
        {shown.map((x) => <label key={x.id} className={`rtrow${open(x) ? "" : " off"}${pick.has(x.id) ? " on" : ""}`}>
          <input type="checkbox" disabled={!open(x)} checked={pick.has(x.id)} onChange={() => toggle(x.id)} />
          <span><b translate="no">{x.name}</b> <span className="muted small" dir="ltr" translate="no">{x.email}</span>
            <span className="muted small" style={{ display: "block" }}>{`${ago(x.last_at)} · ${x.days === 1 ? "יום פעיל אחד" : `${x.days} ימים פעילים`} · ${x.cards === 1 ? "כרטיס אחד" : `${x.cards} כרטיסים`}`}</span></span>
          <span className="rticons">{x.mail && <span title="מקבל/ת מייל"><Ico n="mail" /></span>}{x.push && <span title="התראות בטלפון"><Ico n="bell" /></span>}{x.status && <span className="radiopill">{ST[x.status]}</span>}</span>
        </label>)}
      </div>
    </>}
    <div className="row" style={{ gap: 8, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn primary" disabled={!chosen.length || busy} onClick={go}><Ico n="send" />{busy ? "שולח…" : chosen.length ? `שליחת הזמנה ל-${chosen.length}` : "בחרו משתמשים"}</button>
      {chosen.length > 0 && <span className="small muted">{`${chosen.filter((x) => x.mail).length} מהם יקבלו גם מייל`}</span>}
    </div>
  </div>;
}

/** Admin: who is trying the radio, how much they listen, and what they wrote. */
export default function RadioTesters() {
  const [d, setD] = useState<any>(null), [text, setText] = useState(""), [msg, setMsg] = useState("");
  const load = () => fetch("/api/admin/radio-testers").then((r) => r.json()).then((x) => { setD(x); setText((t) => t || x.text); });
  useEffect(() => { load(); }, []);
  if (!d?.testers) return null;
  const run = async (f: () => Promise<string>) => { setMsg(""); try { setMsg(await f()); } catch (e: any) { setMsg(e.message); } load(); };
  const n = (s: string) => d.testers.filter((x: any) => x.status === s).length;
  const rated = d.feedback.filter((f: any) => f.rating);
  return <>
    <h1><Ico n="headphones" size={34} /> בודקי הרדיו</h1>
    <div className="kpis">
      <div className="kpi c2"><b>{n("yes")}</b><span>משתתפים</span></div>
      <div className="kpi c3"><b>{n("invited")}</b><span>מחכים לתשובה</span></div>
      <div className="kpi c4"><b>{d.testers.reduce((a: number, x: any) => a + x.minutes, 0)}</b><span>דקות האזנה באתר</span></div>
      <div className="kpi c1"><b>{rated.length ? `${Math.round(100 * rated.filter((f: any) => f.rating === 3).length / rated.length)}%` : "—"}</b><span>דירגו "מעולה"</span></div>
    </div>
    <div className="panel">
      <h3>להזמין לנסות</h3>
      <p className="muted small">ההזמנה נשלחת מיד: חלון באתר, התראה לטלפון למי שהפעיל/ה, ומייל למי שהסכים/ה לקבל מיילים. רק מי שעונה "רוצה לנסות" רואה את הנגן ואת עמוד הרדיו. ניהול הרדיו נשאר לאדמינים בלבד. אפשר להזמין גם מהעמוד של כל משתמש/ת.</p>
      <label className="small">נוסח ההזמנה<textarea rows={4} dir="auto" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <ActivePicker text={text} onSent={(m) => { setMsg(m); load(); }} />
      {msg && <p className="small" role="status"><b>{msg}</b></p>}
    </div>
    <div className="panel">
      <h3>{`מי ברשימה (${d.testers.length})`}</h3>
      {!d.testers.length && <p className="muted small">עוד לא הוזמן אף אחד.</p>}
      {d.testers.map((x: any) => <div key={x.user_id} className="radiorow">
        <span><a href={`/admin/users/${x.user_id}`}><b translate="no">{x.name}</b></a> <span className="radiopill">{ST[x.status]}</span>
          <span className="muted small" style={{ display: "block" }}>{`הוזמן/ה ${day(x.invited_at)}`}{x.status === "invited" && !x.push && " · בלי התראות בטלפון, יראה/תראה בכניסה לאתר"}{x.plays > 0 && ` · ${x.plays} הפעלות, ${x.minutes} דקות · לאחרונה ${day(x.last_at)}`}</span></span>
        {(x.status === "yes" || x.status === "invited") && <button className="btn ghost small" onClick={async () => await ask(`להוציא את ${x.name} מבדיקת הרדיו?`) && run(async () => { await send({ remove: x.user_id }); return "הוצא/ה מהבדיקה"; })}>{x.status === "yes" ? "להוציא" : "ביטול ההזמנה"}</button>}
      </div>)}
      <p className="muted small">נספרת רק האזנה באתר. האזנה דרך נגן יוטו לא מזוהה לפי משתמש.</p>
    </div>
    <div className="panel">
      <h3>{`פידבק (${d.feedback.length})`}</h3>
      {!d.feedback.length && <p className="muted small">עוד אין פידבק.</p>}
      {d.feedback.map((f: any) => <div key={f.id} className="radiorow">
        <span><b translate="no">{f.name}</b> {f.rating && <span className="radiopill"><Ico n={FACE[f.rating][0]} /> {FACE[f.rating][1]}</span>}
          {f.text && <span dir="auto" translate="no" style={{ display: "block", whiteSpace: "pre-wrap", margin: "4px 0" }}>{f.text}</span>}
          <span className="muted small" style={{ display: "block" }}>{day(f.created_at)}{f.places && ` · ${f.places.split(",").map((p: string) => PLACE[p]).join(", ")}`}</span></span>
      </div>)}
    </div>
  </>;
}
