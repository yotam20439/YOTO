"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

/** Asked once, on the site (never by email): may we send an occasional short email? */
export default function MailAsk({ show }: { show: boolean }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!show) return;
    // not on top of the import window or a flash right after connecting; a few seconds in
    if (/[?&](yimport|yoto)=/.test(location.search)) return;
    const t = setTimeout(() => setOpen(true), 4000);
    return () => clearTimeout(t);
  }, [show]);
  if (!open) return null;
  const answer = (yes: boolean) => { setOpen(false); fetch("/api/me/email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ yes }) }).catch(() => {}); };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mailask-t">
      <div className="modalbox" style={{ width: "min(440px, 100%)", textAlign: "center" }}>
        <h3 id="mailask-t" style={{ justifyContent: "center" }}><Ico n="letters" size={30} />רוצים לשמוע ראשונים?</h3>
        <p style={{ margin: "6px 0 12px" }}>כדי שנוכל לספר לכם על דברים גדולים שקורים באתר, לפני כולם, אפשר לשלוח לכם מייל מדי פעם? <b>רק כשיש משהו ששווה לשמוע</b>, בלי ניוזלטר ובלי עדכונים קבועים. בכל מייל יש הסרה בלחיצה.</p>
        <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn primary" onClick={() => answer(true)}><Ico n="check" />כן, אפשר</button>
          <button className="btn ghost" data-esc onClick={() => answer(false)}>לא, תודה</button>
        </div>
        <p className="muted small" style={{ margin: "10px 0 0" }}>אפשר לשנות בכל רגע בהגדרות החשבון.</p>
      </div>
    </div>
  );
}
