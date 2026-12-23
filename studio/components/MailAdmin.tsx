"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type S = { ready: boolean; optin: number; unsub: number; unasked: number; starters: number; sent_starter: number };

/** Admin: the few emails the site sends. Only to people who agreed; nobody is emailed to ask (that's a question on the site). */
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
      {!s.ready && <div className="note small"><b>שליחת מיילים עוד לא מוגדרת.</b> צריך להוסיף ב-Vercel את SMTP_URL ואת EMAIL_FROM. עד אז לא נשלח שום מייל.</div>}
      <p className="small" style={{ margin: "6px 0" }}>
        הסכימו לקבל מיילים: <b>{s.optin}</b> · ביקשו הסרה: <b>{s.unsub}</b> · עוד לא נשאלו (יראו את השאלה באתר): <b>{s.unasked}</b><br />
        מייל "הכרטיס הראשון" (יוצא לבד כל ערב למי שהסכים, חיבר Yoto לפני יום ומעלה ועוד לא יצר כרטיס): ממתינים <b>{s.starters}</b> · נשלחו <b>{s.sent_starter}</b>
      </p>
      <button className="btn ghost small" disabled={!s.ready || !!busy} onClick={() => run("test")}>{busy === "test" ? <span className="spin" role="img" aria-label="טוען" /> : <Ico n="send" />}מייל בדיקה אליי</button>
      {msg && <p className="small" style={{ margin: "8px 0 0" }}>{msg}</p>}
    </div>
  );
}
