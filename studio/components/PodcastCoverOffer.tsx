"use client";
import { useState } from "react";
import Ico from "./Ico";

/**
 * Offers one card the new podcast-picture cover: the current cover beside the new one, and a button.
 * Pressing it changes only the cover (in Yoto too). The tracks, their icons and the name stay exactly as they are.
 */
export default function PodcastCoverOffer({ cardId, title, onDone }: { cardId: string; title?: string; onDone?: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [err, setErr] = useState("");
  async function go() {
    setState("busy"); setErr("");
    const r = await fetch("/api/podcast-covers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setState("idle"); return setErr(d.error || "לא הצלחנו להחליף את הכריכה. הכרטיס נשאר כמו שהיה."); }
    setState("done"); onDone?.();
  }
  return (
    <div className="panel">
      {title && <h2 className="h3" style={{ marginTop: 0 }}>{title}</h2>}
      <div className="row" style={{ gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <figure style={{ margin: 0, textAlign: "center" }}><img src={`/api/img/cover/${cardId}`} alt="הכריכה עכשיו" style={{ width: 120, borderRadius: 10 }} /><figcaption className="small muted">עכשיו</figcaption></figure>
        <figure style={{ margin: 0, textAlign: "center" }}><img src={`/api/podcast-covers/${cardId}/preview`} alt="הכריכה החדשה" style={{ width: 120, borderRadius: 10 }} /><figcaption className="small muted">החדשה</figcaption></figure>
      </div>
      {state === "done"
        ? <div className="okbox" style={{ marginTop: 10 }}><Ico n="check" />הכריכה הוחלפה. הכרטיס הפיזי יתעדכן בפעם הבאה שהנגן יתחבר לרשת.</div>
        : <>
            <p className="small muted" style={{ marginBottom: 6 }}>רק הכריכה מתחלפת. הרצועות, האייקונים והשם נשארים בדיוק כמו שהם.</p>
            <button className="btn" disabled={state === "busy"} onClick={go}>{state === "busy" ? "מחליפים…" : "להחליף לכריכה החדשה"}</button>
          </>}
      {err && <div className="note small" style={{ marginTop: 8 }}>{err}</div>}
    </div>
  );
}
