"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import Loader from "./Loader";
import { ask } from "./Dialog";

type R = { id: string; child_name: string; age: string; loves: string; occasion: string; status: string; note: string; job_id: string | null; created_at: string };
type D = { requests: R[]; invited: boolean; ages: string[]; occasions: string[]; status: Record<string, string>; yoto: boolean };

/** The request form and the family's requests. */
export default function PersonalView() {
  const [d, setD] = useState<D | null>(null);
  const [f, setF] = useState({ child_name: "", age: "", loves: "", occasion: "", details: "" });
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const load = () => fetch("/api/personal").then((r) => r.json()).then(setD);
  useEffect(() => { load(); }, []);
  if (!d) return <Loader />;
  const set = (k: keyof typeof f) => (e: any) => setF({ ...f, [k]: e.target.value });
  const send = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await fetch("/api/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || "השליחה נכשלה");
      setOk(true); load();
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  const cancel = async (id: string) => {
    if (!await ask("לשנות את הפרטים? הבקשה תחזור לטופס.")) return;
    await fetch("/api/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: id }) });
    setOk(false); load();
  };
  return (
    <>
      <div className="panel small">
        <h2 className="h3" style={{ marginTop: 0 }}><Ico n="bulb" />איך זה עובד</h2>
        <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.7 }}>
          <li>משפחות שנבחרו מקבלות הזמנה, ומספרות לנו על הילד/ה: שם, גיל, מה הוא/היא אוהב/ת, ולאיזה רגע הסיפור.</li>
          <li>אנחנו כותבים סיפור קצר שהוא/היא הגיבור/ה שלו, ומקריאים אותו בקול.</li>
          <li>תוך כמה ימים הסיפור מגיע ככרטיס חדש ב-Yoto שלכם, ותקבלו התראה.</li>
        </ol>
        <p className="muted" style={{ marginBottom: 0 }}>הכרטיס האישי הוא <b>מתנה, בחינם</b>, כתודה למי שתורם לקהילה. הוא נשאר פרטי שלכם ולא נכנס לספרייה.</p>
      </div>

      {!d.yoto && <div className="note"><Ico n="warn" />כדי שהכרטיס יגיע לנגן, צריך לחבר את חשבון ה-Yoto. <a href="/home">לחיבור ←</a></div>}

      {ok && <div className="okbox"><Ico n="check" />קיבלנו! נעדכן אתכם כשהכרטיס בדרך.</div>}

      {!ok && (d.invited ? (
        <div className="panel">
          <h2 className="h3" style={{ marginTop: 0 }}><Ico n="gift" />נבחרתם! ספרו לנו על הילד/ה</h2>
          <p className="small" style={{ marginTop: 0 }}>תודה שאתם חלק מהקהילה של Myostudio. כמה פרטים, ונכתוב סיפור במיוחד בשבילו/ה.</p>
          <label className="small">שם הילד/ה (כמו שקוראים לו/ה בבית)<input type="text" value={f.child_name} onChange={set("child_name")} maxLength={40} placeholder="למשל: נועה" /></label>
          <label className="small">גיל
            <select value={f.age} onChange={set("age")} style={{ display: "block", width: "100%", marginTop: 4, padding: "10px 12px", borderRadius: 14, border: "2.5px solid var(--line)", font: "inherit", background: "#fff" }}><option value="">בחירה</option>{d.ages.map((a) => <option key={a} value={a}>{a}</option>)}</select>
          </label>
          <label className="small">מה הוא/היא אוהב/ת? (חיות, דמויות, מקומות, תחביבים)<input type="text" value={f.loves} onChange={set("loves")} maxLength={200} placeholder="למשל: דינוזאורים, הים, הכלב שלנו פלפל" /></label>
          <label className="small">לאיזה רגע?
            <select value={f.occasion} onChange={set("occasion")} style={{ display: "block", width: "100%", marginTop: 4, padding: "10px 12px", borderRadius: 14, border: "2.5px solid var(--line)", font: "inherit", background: "#fff" }}><option value="">בחירה</option>{d.occasions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          <label className="small">עוד משהו שכדאי שנדע? (לא חובה)<textarea value={f.details} onChange={set("details")} maxLength={600} rows={3} placeholder="למשל: עוברים לגן חדש בספטמבר ויש קצת חששות" /></label>
          <p className="muted small">אל תכתבו פרטים מזהים כמו שם משפחה, כתובת או טלפון. השם והפרטים משמשים רק לכתיבת הסיפור, והטקסט נשלח להקראה בשירות ElevenLabs. אפשר למחוק את הבקשה בכל רגע, והיא נמחקת גם עם מחיקת החשבון. <a href="/privacy#personal">מדיניות הפרטיות</a></p>
          {err && <p className="err" role="alert">{err}</p>}
          <button className="btn primary big" onClick={send} disabled={busy || !f.child_name.trim() || !f.loves.trim()}>{busy ? <><span className="spin" role="img" aria-label="טוען" />שולחים…</> : <><Ico n="send" />שליחת הפרטים</>}</button>
        </div>
      ) : (
        <div className="panel" style={{ textAlign: "center" }}>
          <h2 className="h3" style={{ marginTop: 0, justifyContent: "center" }}><Ico n="hourglass" />בקרוב, למשתמשים נבחרים</h2>
          <p><b>מה זה?</b> כרטיס Yoto עם סיפור מקורי שנכתב ומוקרא במיוחד בשביל הילד/ה שלכם: הוא/היא הגיבור/ה, עם השם שלו/ה והדברים שהוא/היא אוהב/ת.</p>
          <p>את הכרטיסים האישיים הראשונים נשלח כתודה למשפחות שתורמות לקהילה: משתפות כרטיסים בספרייה, ועוזרות למשפחות אחרות למצוא תוכן טוב.</p>
          <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
            <a className="btn primary" href="/home#mycards"><Ico n="globe" />לשתף כרטיס בספרייה</a>
            <a className="btn ghost" href="/library"><Ico n="books" />לספרייה</a>
          </div>
          <p className="muted small" style={{ marginBottom: 0 }}>נבחרתם? תקבלו התראה, והטופס יופיע כאן.</p>
        </div>
      ))}

      {d.requests.some((r) => r.status !== "invited") && (
        <div className="panel">
          <h2 className="h3" style={{ marginTop: 0 }}><Ico n="gift" />הבקשות שלי</h2>
          {d.requests.filter((r) => r.status !== "invited").map((r) => (
            <div key={r.id} className="row between" style={{ padding: "8px 0", borderTop: "1px dashed var(--line)", flexWrap: "wrap", gap: 8 }}>
              <div>
                <b>סיפור ל{r.child_name}</b>{r.age && <span className="muted small"> · {r.age}</span>}{r.occasion && <span className="muted small"> · {r.occasion}</span>}
                {r.note && <p className="small" style={{ margin: "4px 0 0" }}>{r.note}</p>}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <span className={`pill ${r.status === "sent" ? "" : "wait"}`}>{d.status[r.status] || r.status}</span>
                {r.status === "sent" && r.job_id && <a className="btn ghost small" href={`/jobs/${r.job_id}`}>לכרטיס ←</a>}
                {r.status === "new" && <button className="btn ghost small" onClick={() => cancel(r.id)}>שינוי פרטים</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
