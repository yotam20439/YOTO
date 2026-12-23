"use client";
import { useState } from "react";
import Ico from "./Ico";

/** Admin: a one-time link to choose a new password, for someone who can't sign in and has no Yoto connected. */
export default function ResetLinkButton({ userId, name, email }: { userId: string; name: string; email: string }) {
  const [link, setLink] = useState("");
  const [err, setErr] = useState("");
  async function make() {
    const r = await fetch("/api/admin/reset-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setErr(d.error || "משהו השתבש");
    setLink(d.link);
  }
  const text = `שלום ${name}, זה קישור לבחירת סיסמה חדשה ב-Myostudio (עובד פעם אחת, ל-48 שעות): ${link}`;
  if (!link) return <><button className="btn ghost" onClick={make}><Ico n="key" />קישור לאיפוס סיסמה</button>{err && <span className="small err" role="alert">{err}</span>}</>;
  return (
    <div className="msgbox" style={{ width: "100%" }}>
      <p className="small" style={{ margin: 0 }}>שלחו את הקישור ל{name}. הוא עובד פעם אחת, ל-48 שעות:</p>
      <input type="text" readOnly dir="ltr" value={link} onFocus={(e) => e.target.select()} />
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <a className="btn primary" href={`mailto:${email}?subject=${encodeURIComponent("סיסמה חדשה ל-Myostudio")}&body=${encodeURIComponent(text)}`}><Ico n="mail" />במייל</a>
        <a className="btn ghost" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Ico n="whatsapp" />בוואטסאפ</a>
        <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(link)}><Ico n="link" />להעתיק</button>
      </div>
    </div>
  );
}
