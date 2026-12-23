"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import SupportButton from "./SupportButton";

/** Once, after a family made a few cards: if the site helps them, they can help it. "Not now" never asks again. */
export default function SupportAsk({ show }: { show: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!show) return;
    if (/[?&](yimport|yoto)=/.test(location.search)) return;
    let gone = false;
    const t = setTimeout(() => {
      fetch("/api/support?ask=1").then((r) => (r.ok ? r.json() : null)).then((d) => { if (!gone && d?.show) setN(d.n); }).catch(() => {});
    }, 3000);
    return () => { gone = true; clearTimeout(t); };
  }, [show]);
  if (!n) return null;
  const seen = () => { setN(0); fetch("/api/support", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ seen: true }) }).catch(() => {}); };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="sask-t">
      <div className="modalbox" style={{ width: "min(440px, 100%)", textAlign: "center" }}>
        <h3 id="sask-t" style={{ justifyContent: "center" }}><Ico n="heart" size={30} />כבר יצרתם {n} כרטיסים!</h3>
        <p style={{ margin: "6px 0 12px" }}>איזה כיף שהאתר עוזר לכם. Myostudio חינמי ונשאר חינמי, אבל יש לו עלויות של שרתים, אחסון והקראה. אם בא לכם לעזור לו להמשיך ולגדול, אפשר להעביר כל סכום ב-Bit. <b>לגמרי בהתנדבות.</b></p>
        <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <SupportButton label="לתמוך ב-Bit" from="ask" onDone={seen} />
          <button className="btn ghost" data-esc onClick={seen}>לא עכשיו</button>
        </div>
        <p className="muted small" style={{ margin: "10px 0 0" }}>לא נשאל שוב. אפשר תמיד למצוא את זה בתפריט, תחת "תמיכה באתר".</p>
      </div>
    </div>
  );
}
