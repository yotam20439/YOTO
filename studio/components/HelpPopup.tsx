"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

export type Trouble = { reason: "empty" | "failed" | "stuck"; jobId: string; title: string; errors: string[] };

const TEXT: Record<Trouble["reason"], string> = {
  empty: "לא מצאנו קבצי שמע בקישור הזה.",
  failed: "חלק מהרצועות לא הצליחו לעלות.",
  stuck: "היצירה לא מתקדמת כבר הרבה זמן.",
};

/** "Something didn't work – write to me": opens once per job and problem, and on demand. */
export default function HelpPopup({ trouble, open, onClose }: { trouble: Trouble; open: boolean; onClose: () => void }) {
  const [c, setC] = useState<{ email: string; facebook: string } | null>(null);
  useEffect(() => { if (open && !c) fetch("/api/contact").then((r) => r.json()).then(setC).catch(() => setC({ email: "", facebook: "" })); }, [open, c]);
  if (!open) return null;
  const body = [
    "היי,", "", `ניסיתי ליצור כרטיס ומשהו לא עבד: ${TEXT[trouble.reason]}`, "",
    `כרטיס: ${trouble.title || "—"}`, `מספר יצירה: ${trouble.jobId}`,
    ...(trouble.errors.length ? ["", "השגיאות שהופיעו:", ...trouble.errors.slice(0, 5).map((e) => `• ${e}`)] : []),
    "", "(אפשר להוסיף כאן איזה קישור הדבקתם)",
  ].join("\n");
  const mail = c?.email ? `mailto:${c.email}?subject=${encodeURIComponent("Myostudio – משהו לא עבד")}&body=${encodeURIComponent(body)}` : "";
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modalbox">
        <button className="x" onClick={onClose} aria-label="סגירה"><Ico n="x" /></button>
        <h3><Ico n="sad" />משהו לא עבד</h3>
        <p>{TEXT[trouble.reason]} זה לא אמור לקרות, ואשמח לעזור.</p>
        <p className="muted small">נתקעתם? כתבו לי ואעזור לכם לפתור את הבעיה. ההודעה כבר תכלול את הפרטים שצריך.</p>
        {trouble.errors.length > 0 && <div className="note small">{trouble.errors.slice(0, 3).map((e, i) => <div key={i}>• {e}</div>)}</div>}
        <div className="choices">
          {!c && <p className="muted"><span className="spin" role="img" aria-label="טוען" /></p>}
          {mail && <a className="choice" href={mail}><b><Ico n="mail" />לכתוב לי במייל</b><span dir="ltr" style={{ alignSelf: "flex-start" }}>{c!.email}</span></a>}
          {c?.facebook && <a className="choice" href={c.facebook} target="_blank" rel="noopener"><b><Ico n="chat" />לכתוב לי בפייסבוק</b><span>נפתח בחלון חדש</span></a>}
        </div>
        <div className="row" style={{ marginTop: 12 }}><button className="btn ghost" onClick={onClose}>לא עכשיו</button></div>
      </div>
    </div>
  );
}
