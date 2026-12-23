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

/** Admin: who is trying the radio, how much they listen, and what they wrote. */
export default function RadioTesters() {
  const [d, setD] = useState<any>(null), [email, setEmail] = useState(""), [text, setText] = useState(""), [msg, setMsg] = useState("");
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
      <p className="muted small">ההזמנה נשלחת מיד: חלון באתר, והתראה לטלפון למי שהפעיל/ה. רק מי שעונה "רוצה לנסות" רואה את הנגן ואת עמוד הרדיו. ניהול הרדיו נשאר לאדמינים בלבד. אפשר להזמין גם מהעמוד של כל משתמש/ת.</p>
      <label className="small">נוסח ההזמנה<textarea rows={4} dir="auto" maxLength={600} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="row" style={{ gap: 8, marginTop: 8 }}>
        <input type="email" dir="ltr" aria-label="המייל של המשתמש/ת" placeholder="המייל של המשתמש/ת" value={email} onChange={(e) => setEmail(e.target.value)} style={{ flex: "1 1 200px", width: "auto" }} />
        <button className="btn primary" disabled={!email.trim()} onClick={async () => await ask(`לשלוח הזמנה ל-${email.trim()}? ההזמנה נשלחת מיד.`, { ok: "לשלוח" }) && run(async () => { const r = await send({ invite: true, email: email.trim(), text }); setEmail(""); return `ההזמנה נשלחה ל${r.name}`; })}><Ico n="send" />שליחת הזמנה</button>
      </div>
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
