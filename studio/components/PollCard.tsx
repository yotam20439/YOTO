"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type Poll = { open: boolean; id: string; question: string; options: { id: string; label: string; icon: string }[]; mine: string | null };

/** The home page poll, as a card of the site: three big choices, a thank-you after voting, and a close button. */
export default function PollCard() {
  const [p, setP] = useState<Poll | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [again, setAgain] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    fetch("/api/poll").then((r) => r.json()).then((d) => {
      if (!d.open) return;
      try { if (localStorage.getItem(`poll_closed_${d.id}`)) return; } catch {}
      setP(d);
    }).catch(() => {});
  }, []);
  if (!p || gone) return null;
  async function pick(id: string) {
    setBusy(id);
    const r = await fetch("/api/poll", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ choice: id }) });
    setBusy(null);
    if (r.ok) { setP({ ...p!, mine: id }); setAgain(false); }
  }
  const close = () => { try { localStorage.setItem(`poll_closed_${p.id}`, "1"); } catch {} setGone(true); };
  const voted = !!p.mine && !again;
  return (
    <div className="panel pollcard" role="region" aria-label="סקר">
      <button className="x" onClick={close} aria-label="סגירה" title="סגירה">✕</button>
      <p className="pollkick"><Ico n="chat" />שאלה קצרה</p>
      {voted ? (
        <div className="polldone">
          <p><b><Ico n="heart" />תודה! זה עוזר לנו להחליט איך לבנות את האפליקציה.</b></p>
          <p className="small muted">בחרתם: {p.options.find((o) => o.id === p.mine)?.label}. <button className="linkbtn" onClick={() => setAgain(true)}>לשנות</button></p>
        </div>
      ) : (
        <>
          <h2 className="h3">{p.question}</h2>
          <div className="pollopts">
            {p.options.map((o) => (
              <button key={o.id} className={`pollopt${p.mine === o.id ? " on" : ""}`} onClick={() => pick(o.id)} disabled={!!busy}>
                {busy === o.id ? <span className="spin" role="img" aria-label="טוען" /> : <Ico n={o.icon} size={30} />}<span>{o.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
