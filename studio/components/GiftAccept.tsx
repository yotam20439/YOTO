"use client";
import { useState } from "react";
import Ico from "./Ico";

type G = { id: string; title: string; from: string; status: string; jobId: string | null; request: string | null; tracks: string[] };

/** Take (or turn down) a card someone sent privately. The copy goes to my own Yoto account. */
export default function GiftAccept({ gift, connected }: { gift: G; connected: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [status, setStatus] = useState(gift.status);
  async function send(body: object) {
    setBusy(true); setErr("");
    const r = await fetch(`/api/gifts/${gift.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "לא הצלחתי");
    if (d.jobId) location.href = `/jobs/${d.jobId}`; else setStatus("declined");
  }
  return (
    <div className="panel">
      <h1 style={{ marginTop: 0 }}>🎁 {gift.from} שלח/ה לך כרטיס</h1>
      <p><b dir="auto" translate="no">{gift.title}</b>{gift.request && <span className="muted"> · בעקבות הבקשה "<bdi>{gift.request}</bdi>"</span>}</p>
      {gift.tracks.length > 0 && <ol className="small muted" style={{ maxHeight: 220, overflow: "auto" }}>{gift.tracks.map((t, i) => <li key={i} dir="auto">{t}</li>)}</ol>}
      <p className="muted small">הכרטיס נשלח רק אליך ולא עלה לספרייה הציבורית. הוא יתווסף לחשבון ה-Yoto שלך כמו כל כרטיס שיוצרים באתר, ואפשר יהיה לצרוב אותו לכרטיס ריק או להשמיע אותו מהאפליקציה.</p>
      {err && <div className="err small" role="alert">{err}</div>}
      {status === "accepted" && gift.jobId ? <a className="btn primary" href={`/jobs/${gift.jobId}`}><Ico n="check" />הכרטיס כבר אצלך · לצפייה ←</a>
        : status === "declined" ? <p className="muted">ויתרת על הכרטיס הזה.</p>
        : !connected ? <a className="btn primary" href={`/api/yoto/connect?back=/gift/${gift.id}`}>חיבור חשבון ה-Yoto והוספה</a>
        : <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn primary" disabled={busy} onClick={() => send({ accept: true })}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "הוספה לחשבון שלי"}</button>
            <button className="btn ghost" disabled={busy} onClick={() => send({ decline: true })}>לא תודה</button>
          </div>}
    </div>
  );
}
