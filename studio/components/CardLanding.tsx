"use client";
import type React from "react";
import { useState } from "react";
import FlipCard from "./FlipCard";
import WhatsAppShare from "./WhatsAppShare";
import Ico from "./Ico";

type T = { title: string; icon: string | null; duration: number };

/** The page a shared card link opens: the card, and one button to add it. */
/** preview: a card not published yet (its key shows the cover), with no add or share buttons. */
export default function CardLanding({ id, title, about, tracks, likes, adds, v, loggedIn, yoto, preview }: { id: string; title: string; about: string; tracks: T[]; likes: number; adds: number; v: number; loggedIn: boolean; yoto: boolean; preview?: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function add() {
    if (!loggedIn) return document.querySelector("form")?.scrollIntoView({ behavior: "smooth" });
    if (!yoto) return (location.href = `/api/yoto/connect?back=/c/${id}`);
    setBusy(true); setErr("");
    const r = await fetch(`/api/library/${id}/add`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); return setErr(d.error || "ההוספה נכשלה"); }
    location.href = `/jobs/${d.jobId}`;
  }
  const mins = Math.round(tracks.reduce((a, t) => a + (t.duration || 0), 0) / 60);
  return (
    <div className="wrap landing">
      {preview === undefined && <p className="muted small" style={{ textAlign: "center", margin: 0 }}><Ico n="gift" />מישהו שיתף איתך כרטיס Yoto</p>}
      <h1 style={{ textAlign: "center" }} translate="no">{title}</h1>
      {about && <p className="muted" style={{ textAlign: "center" }}>{about}</p>}
      <div className="landcard"><FlipCard noEdit coverSrc={`/api/img/library/${id}?v=${v}${preview ? `&preview=${preview}` : ""}`} card={{ id, title, tracks }} /></div>
      <p className="small" style={{ textAlign: "center" }}>
        {([tracks.length === 1 ? "רצועה אחת" : tracks.length ? `${tracks.length} רצועות` : "", mins ? `${mins} דק׳` : "", likes ? <><Ico n="heart" />{`${likes}`}</> : "", adds ? <><Ico n="plus" />{`${adds} הוסיפו`}</> : ""] as React.ReactNode[]).filter(Boolean).map((x, i) => <span key={i}>{i > 0 && " · "}{x}</span>)}
      </p>
      {err && <div className="err">{err}</div>}
      {preview === undefined && <div style={{ textAlign: "center" }}>
        <button className="btn primary big" onClick={add} disabled={busy}>{busy ? <span className="spin" /> : loggedIn ? (yoto ? <><Ico n="plus" />{"להוסיף ל-Yoto שלי"}</> : <><Ico n="link" />{"לחבר Yoto ולהוסיף"}</>) : <><Ico n="plus" />{"אני רוצה את הכרטיס הזה"}</>}</button>
        <div style={{ marginTop: 14 }}><p className="muted small" style={{ margin: "0 0 6px" }}>מכירים מישהו שהכרטיס הזה יתאים לו?</p><WhatsAppShare id={id} title={title} /></div>
        {loggedIn && <p className="small"><a href="/library">לעוד כרטיסים בספרייה ←</a></p>}
      </div>}
    </div>
  );
}
