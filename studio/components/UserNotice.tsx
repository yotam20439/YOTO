"use client";
import { useState } from "react";
import Ico from "./Ico";

type Msg = { id: number; kind: string; text: string; entry_title: string | null };

/** A message from the site's admin (a warning or a note), shown until the user taps "got it". */
export default function UserNotice({ msgs }: { msgs: Msg[] }) {
  const [list, setList] = useState(msgs);
  const m = list[0];
  if (!m) return null;
  async function ok() {
    await fetch("/api/me/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: m.id }) }).catch(() => {});
    setList((l) => l.slice(1));
  }
  return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className={`modalbox notice ${m.kind}`}>
        <h3>{m.kind === "warning" ? <><Ico n="warn" />הודעה חשובה מצוות Myostudio</> : <><Ico n="mail" />הודעה מצוות Myostudio</>}</h3>
        {m.entry_title && <p className="small muted">לגבי הכרטיס <b translate="no" dir="auto">"{m.entry_title}"</b></p>}
        <p dir="auto" translate="no" style={{ whiteSpace: "pre-wrap" }}>{m.text}</p>
        <div className="row"><button className="btn primary" data-esc onClick={ok}>הבנתי</button></div>
      </div>
    </div>
  );
}
