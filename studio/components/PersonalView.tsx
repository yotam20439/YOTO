"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import Loader from "./Loader";

type R = { id: string; child_name: string; age: string; loves: string; occasion: string; status: string; note: string; job_id: string | null; created_at: string };
type D = { requests: R[]; open: boolean; ages: string[]; occasions: string[]; status: Record<string, string>; yoto: boolean };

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
  const openReq = d.requests.find((r) => r.status === "new" || r.status === "making");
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
    if (!confirm("לבטל את הבקשה?")) return;
    await fetch("/api/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: id }) });
    setOk(false); load();
  };
  return (
    <>
      <div className="panel small">
        <h3 style={{ marginTop: 0 }}><Ico n="bulb" />איך זה עובד</h3>
        <ol style={{ margin: 0, paddingInlineStart: 20, lineHeight: 1.7 }}>
          <li>ממלאים כמה פרטים: שם, גיל, מה הוא/היא אוהב/ת, ולאיזה רגע הסיפור.</li>
          <li>אנחנו כותבים סיפור קצר שהוא/היא הגיבור/ה שלו, ומקריאים אותו בקול.</li>
          <li>תוך כמה ימים הסיפור מגיע ככרטיס חדש ב-Yoto שלכם, ותקבלו התראה.</li>
        </ol>
        <p className="muted" style={{ marginBottom: 0 }}>בתקופת הפיילוט זה <b>בחינם</b>, ומספר המקומות מוגבל. הכרטיס נשאר פרטי שלכם ולא נכנס לספרייה.</p>
      </div>

      {!d.yoto && <div className="note"><Ico n="warn" />כדי שהכרטיס יגיע לנגן, צריך לחבר את חשבון ה-Yoto. <a href="/home">לחיבור ←</a></div>}

      {ok && <div className="okbox"><Ico n="check" />הבקשה התקבלה! נעדכן אתכם כשהכרטיס בדרך.</div>}

      {!openReq && !ok && (d.open ? (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}><Ico n="memo" />בקשה לכרטיס אישי</h3>
          <label className="small">שם הילד/ה (כמו שקוראים לו/ה בבית)<input type="text" value={f.child_name} onChange={set("child_name")} maxLength={40} placeholder="למשל: נועה" /></label>
          <label className="small">גיל
            <select value={f.age} onChange={set("age")} style={{ display: "block", width: "100%", marginTop: 4 }}><option value="">בחירה</option>{d.ages.map((a) => <option key={a} value={a}>{a}</option>)}</select>
          </label>
          <label className="small">מה הוא/היא אוהב/ת? (חיות, דמויות, מקומות, תחביבים)<input type="text" value={f.loves} onChange={set("loves")} maxLength={200} placeholder="למשל: דינוזאורים, הים, הכלב שלנו פלפל" /></label>
          <label className="small">לאיזה רגע?
            <select value={f.occasion} onChange={set("occasion")} style={{ display: "block", width: "100%", marginTop: 4 }}><option value="">בחירה</option>{d.occasions.map((o) => <option key={o} value={o}>{o}</option>)}</select>
          </label>
          <label className="small">עוד משהו שכדאי שנדע? (לא חובה)<textarea value={f.details} onChange={set("details")} maxLength={600} rows={3} placeholder="למשל: עוברים לגן חדש בספטמבר ויש קצת חששות" /></label>
          <p className="muted small">אל תכתבו פרטים מזהים כמו שם משפחה, כתובת או טלפון. השם והפרטים משמשים רק לכתיבת הסיפור, והטקסט נשלח להקראה בשירות ElevenLabs. אפשר למחוק את הבקשה בכל רגע, והיא נמחקת גם עם מחיקת החשבון. <a href="/privacy#personal">מדיניות הפרטיות</a></p>
          {err && <p className="err">{err}</p>}
          <button className="btn primary big" onClick={send} disabled={busy || !f.child_name.trim() || !f.loves.trim()}>{busy ? <><span className="spin" />שולחים…</> : <><Ico n="send" />שליחת הבקשה</>}</button>
        </div>
      ) : (
        <div className="note"><Ico n="hourglass" />הפיילוט מלא כרגע. נסו שוב בעוד כמה ימים!</div>
      ))}

      {d.requests.length > 0 && (
        <div className="panel">
          <h3 style={{ marginTop: 0 }}><Ico n="gift" />הבקשות שלי</h3>
          {d.requests.map((r) => (
            <div key={r.id} className="row between" style={{ padding: "8px 0", borderTop: "1px dashed var(--line)", flexWrap: "wrap", gap: 8 }}>
              <div>
                <b>סיפור ל{r.child_name}</b>{r.age && <span className="muted small"> · {r.age}</span>}{r.occasion && <span className="muted small"> · {r.occasion}</span>}
                {r.note && <p className="small" style={{ margin: "4px 0 0" }}>{r.note}</p>}
              </div>
              <div className="row" style={{ gap: 6 }}>
                <span className={`pill ${r.status === "sent" ? "" : "wait"}`}>{d.status[r.status] || r.status}</span>
                {r.status === "sent" && r.job_id && <a className="btn ghost small" href={`/jobs/${r.job_id}`}>לכרטיס ←</a>}
                {r.status === "new" && <button className="btn ghost small" onClick={() => cancel(r.id)}>ביטול</button>}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
