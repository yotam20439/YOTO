"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type C = { id: string; title: string; own: number };

/** Families who made a card of their own and didn't share it: would they like to share it with the community? */
export default function OwnShareAsk({ show, onSettled }: { show: boolean; onSettled?: () => void }) {
  const [cards, setCards] = useState<C[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!show) return;
    if (/[?&](yimport|yoto)=/.test(location.search)) return;
    let gone = false;
    const t = setTimeout(() => {
      fetch("/api/library/own-ask").then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (gone) return;
        if (!d?.cards?.length) { onSettled?.(); return; }
        setCards(d.cards); setOpen(true);
      }).catch(() => onSettled?.());
    }, 5000);
    return () => { gone = true; clearTimeout(t); };
  }, [show]);
  if (!open) return null;
  const answer = (act: "later" | "no") => { setOpen(false); onSettled?.(); fetch("/api/library/own-ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ act }) }).catch(() => {}); };
  // opening a card to share it counts as "later": if they don't share, we won't ask again for two weeks
  const go = (id: string) => { answer("later"); location.href = `/cards/${id}#share`; };
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="ownask-t">
      <div className="modalbox" style={{ width: "min(460px, 100%)", textAlign: "center" }}>
        <h3 id="ownask-t" style={{ justifyContent: "center" }}><Ico n="mic" size={30} />ראינו שיצרתם תוכן משלכם!</h3>
        <p style={{ margin: "6px 0 12px" }}>רוצים לשתף אותו עם הקהילה? משפחות אחרות יוכלו להוסיף אותו לנגן שלהן בלחיצה. משתפים רק אם בא לכם, ורק תוכן בלי פרטים אישיים.</p>
        <div style={{ display: "grid", gap: 6, margin: "0 0 12px" }}>
          {cards.map((c) => (
            <button key={c.id} className="btn ghost" style={{ justifyContent: "space-between" }} onClick={() => go(c.id)}>
              <span><Ico n="headphones" />{c.title}</span><span className="small">לשיתוף ←</span>
            </button>
          ))}
        </div>
        <div className="row" style={{ gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn ghost" data-esc onClick={() => answer("later")}>אולי אחר כך</button>
          <button className="btn ghost" onClick={() => answer("no")}>לא, תודה</button>
        </div>
      </div>
    </div>
  );
}
