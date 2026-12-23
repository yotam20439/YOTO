"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

type R = { id: string; text: string; votes: number; voted: boolean; mine: boolean; by: string; done: { id: string; title: string } | null; at: number };
const DAYS = 14;

/**
 * Home page: the newest open requests for the library ("missing a card of…"), for everyone to see. Whoever has such a
 * card can share it from the library page; others tap "me too". Closing it hides it until a newer request comes in.
 */
export default function RequestsCard() {
  const [list, setList] = useState<R[] | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    fetch("/api/library/requests").then((r) => r.json()).then((d) => {
      const open: R[] = (d.requests || []).filter((r: R) => !r.done && Date.now() - r.at < DAYS * 864e5).sort((a: R, b: R) => b.at - a.at).slice(0, 3);
      if (!open.length) return;
      try { if (Number(localStorage.getItem("req_card_seen") || 0) >= open[0].at) return; } catch {}
      setList(open);
    }).catch(() => {});
  }, []);
  if (!list || gone) return null;
  const close = () => { try { localStorage.setItem("req_card_seen", String(list[0].at)); } catch {} setGone(true); };
  async function vote(r: R) {
    setList((l) => (l || []).map((x) => (x.id === r.id ? { ...x, voted: !r.voted, votes: x.votes + (r.voted ? -1 : 1) } : x)));
    await fetch(`/api/library/requests/${r.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ vote: !r.voted }) }).catch(() => {});
  }
  return (
    <div className="panel pollcard reqcard" role="region" aria-label="בקשות לספרייה">
      <button className="x" onClick={close} aria-label="סגירה" title="סגירה">✕</button>
      <p className="pollkick"><Ico n="chat" />מבקשים בספרייה</p>
      <h2 className="h3">{list.length === 1 ? "מישהו מחפש כרטיס. יש לכם?" : "משפחות מחפשות כרטיסים. יש לכם?"}</h2>
      <ul className="reqlist">
        {list.map((r) => (
          <li key={r.id}>
            <span className="reqtext"><b>{r.text}</b>{r.by && !r.mine ? <small> · {r.by}</small> : r.mine ? <small> · הבקשה שלכם</small> : null}</span>
            {!r.mine && <button type="button" className={`btn small${r.voted ? " on" : ""}`} onClick={() => vote(r)} aria-pressed={r.voted}>
              <Ico n="heart" />{r.voted ? "גם אני ✓" : "גם אני"}{r.votes > 1 ? ` (${r.votes})` : ""}</button>}
          </li>
        ))}
      </ul>
      <a className="btn primary" href="/library#requests"><Ico n="books" />יש לי כרטיס כזה</a>
    </div>
  );
}
