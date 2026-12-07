"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type S = { ready: boolean; optin: number; unsub: number; starters: number; askable: number; sent_starter: number; sent_ask: number };

/** Admin: the few emails the site sends. The daily "first card" email goes by itself to those who agreed; the one-time question is a button. */
export default function MailAdmin() {
  const [s, setS] = useState<S | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");
  const load = () => fetch("/api/admin/mail").then((r) => r.json()).then(setS).catch(() => {});
  useEffect(() => { load(); }, []);
  const run = async (act: string) => {
    setBusy(act); setMsg("");
    const r = await fetch("/api/admin/mail", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act }) });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    setMsg(!r.ok ? `⚠️ ${d.error || "נכשל"}` : act === "test" ? "✅ נשלח אליך מייל בדיקה" : `✅ נשלחו ${d.sent} מיילים`);
    load();
  };
  if (!s) return null;
  return (
    <div className="panel">
      <h3><Ico n="letters" />מיילים</h3>
      {!s.ready && <div className="note small"><b>שליחת מיילים עוד לא מוגדרת.</b> צריך להוסיף ב-Vercel את SMTP_URL (למשל Gmail עם סיסמת אפליקציה) ואת EMAIL_FROM. עד אז לא נשלח שום מייל.</div>}
      <p className="small" style={{ margin: "6px 0" }}>
        הסכימו לקבל מיילים: <b>{s.optin}</b> · ביקשו הסרה: <b>{s.unsub}</b><br />
        מייל "הכרטיס הראשון" (נשלח לבד כל ערב למי שהסכים, חיבר Yoto לפני יום ומעלה ועוד לא יצר כרטיס): ממתינים <b>{s.starters}</b> · נשלחו <b>{s.sent_starter}</b><br />
        מתאימים אבל לא הסכימו: <b>{s.askable}</b> · קיבלו את השאלה החד-פעמית: <b>{s.sent_ask}</b>
      </p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button className="btn ghost small" disabled={!s.ready || !!busy} onClick={() => run("test")}>{busy === "test" ? <span className="spin" /> : <Ico n="send" />}מייל בדיקה אליי</button>
        <button className="btn ghost small" disabled={!s.ready || !s.askable || !!busy} onClick={() => {
          if (confirm(`לשלוח ל-${Math.min(60, s.askable)} משתמשים שלא הסכימו מייל חד-פעמי: כרטיסים מוכנים, שאלה אם מותר לשלוח להם מדי פעם מייל, וקישור להסרה?\n\nשים לב: לפי חוק התקשורת (סעיף 30א) שליחת מייל פרסומי בלי הסכמה מראש עלולה להיות אסורה, גם כשהוא שואל על הסכמה. כדאי לוודא שזה בסדר מבחינתך לפני השליחה.`)) run("ask");
        }}>{busy === "ask" ? <span className="spin" /> : <Ico n="letters" />}שליחת השאלה החד-פעמית</button>
      </div>
      {msg && <p className="small" style={{ margin: "8px 0 0" }}>{msg}</p>}
    </div>
  );
}
