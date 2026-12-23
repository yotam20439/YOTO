"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

/** Once per family: personal cards are coming, first as a thank-you to families who give to the community. */
export default function PersonalSoon({ show, onSettled }: { show: boolean; onSettled?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!show) return;
    if (/[?&](yimport|yoto)=/.test(location.search)) return;
    let gone = false;
    const t = setTimeout(() => {
      fetch("/api/personal?soon=1").then((r) => (r.ok ? r.json() : null)).then((d) => { if (gone) return; if (d?.show) setOpen(true); else onSettled?.(); }).catch(() => onSettled?.());
    }, 3000);
    return () => { gone = true; clearTimeout(t); };
  }, [show]);
  if (!open) return null;
  const seen = () => { setOpen(false); onSettled?.(); fetch("/api/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ soonSeen: true }) }).catch(() => {}); };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="psoon-t">
      <div className="modalbox" style={{ width: "min(460px, 100%)", textAlign: "center" }}>
        <h3 id="psoon-t" style={{ justifyContent: "center" }}><Ico n="sparkle" size={30} />בקרוב: כרטיס אישי</h3>
        <p style={{ margin: "6px 0 10px" }}><b>מה זה?</b> כרטיס Yoto עם סיפור מקורי שנכתב ומוקרא במיוחד בשביל הילד/ה שלכם: הוא/היא הגיבור/ה, עם השם שלו/ה והדברים שהוא/היא אוהב/ת.</p>
        <p style={{ margin: "0 0 12px" }}><b>בקרוב נשלח אותו למשתמשים נבחרים</b>, כתודה למי שתורם לקהילה: משתף כרטיסים בספרייה ועוזר למשפחות אחרות למצוא תוכן טוב.</p>
        <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <a className="btn primary" href="/home#mycards" onClick={seen}><Ico n="globe" />לשתף כרטיס בספרייה</a>
          <button className="btn ghost" data-esc onClick={seen}>הבנתי</button>
        </div>
      </div>
    </div>
  );
}
