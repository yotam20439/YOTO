"use client";
import { radioQuiet } from "@/lib/radio";
import type React from "react";
import { useEffect, useRef, useState } from "react";
import FlipCard from "./FlipCard";
import WhatsAppShare from "./WhatsAppShare";
import Ico from "./Ico";

type T = { title: string; icon: string | null; duration: number };

/** The page a shared card link opens: the card, and one button to add it. */
/** preview: a card not published yet (its key shows the cover), with no add or share buttons. */
export default function CardLanding({ id, title, about, tracks, likes, adds, v, loggedIn, yoto, preview, listen }: { id: string; title: string; about: string; tracks: T[]; likes: number; adds: number; v: number; loggedIn: boolean; yoto: boolean; preview?: string; listen?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  /* a 30-second taste of the first track, as in the library */
  const [playing, setPlaying] = useState<{ left: number; loading: boolean } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<any>(null);
  function stopListen() { audio.current?.pause(); clearInterval(timer.current); setPlaying(null); }
  function listenNow() {
    if (playing) return stopListen();
    const a = audio.current || (audio.current = new Audio());
    a.src = `/api/library/${id}/preview`; a.currentTime = 0;
    setPlaying({ left: 30, loading: true }); setErr("");
    a.oncanplay = () => setPlaying((p) => (p ? { ...p, loading: false } : p));
    a.onended = stopListen;
    a.onerror = () => { stopListen(); setErr("לא הצלחתי לנגן את הקטע הזה"); };
    radioQuiet();
    a.play().catch(() => stopListen());
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const left = 30 - Math.floor((Date.now() - t0) / 1000);
      if (left <= 0) stopListen(); else setPlaying((p) => (p ? { ...p, left } : p));
    }, 500);
  }
  useEffect(() => () => { audio.current?.pause(); clearInterval(timer.current); }, []);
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
      {listen && preview === undefined && <div style={{ textAlign: "center", marginBottom: 10 }}>
        <button className={`btn ghost${playing ? " on" : ""}`} onClick={listenNow} title="האזנה לחצי דקה מהרצועה הראשונה">
          {playing ? (playing.loading ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="pause" />{`${playing.left}`}</>) : <><Ico n="play" />{"האזנה"}</>}
        </button>
      </div>}
      {err && <div className="err" role="alert">{err}</div>}
      {preview === undefined && <div style={{ textAlign: "center" }}>
        <button className="btn primary big" onClick={add} disabled={busy}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : loggedIn ? (yoto ? <><Ico n="plus" />{"להוסיף ל-Yoto שלי"}</> : <><Ico n="link" />{"לחבר Yoto ולהוסיף"}</>) : <><Ico n="plus" />{"אני רוצה את הכרטיס הזה"}</>}</button>
        <div style={{ marginTop: 14 }}><p className="muted small" style={{ margin: "0 0 6px" }}>מכירים מישהו שהכרטיס הזה יתאים לו?</p><WhatsAppShare id={id} title={title} /></div>
        {loggedIn && <p className="small"><a href="/library">לעוד כרטיסים בספרייה ←</a></p>}
      </div>}
    </div>
  );
}
