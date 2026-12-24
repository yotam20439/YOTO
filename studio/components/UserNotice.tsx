"use client";
import { useState } from "react";
import Ico from "./Ico";

type Msg = { id: number; kind: string; text: string; entry_id?: string | null; entry_title: string | null };

/** A message from the site's admin (a warning or a note), shown until the user taps "got it". */
export default function UserNotice({ msgs }: { msgs: Msg[] }) {
  const [list, setList] = useState(msgs);
  // a card someone sent me isn't shown over its own page, where I'm already taking it
  const m = list.find((x) => !(x.kind === "gift" && typeof location !== "undefined" && location.pathname === `/gift/${x.entry_id}`));
  if (!m) return null;
  const cur = m;
  async function ok() {
    await fetch("/api/me/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: cur.id }) }).catch(() => {});
    setList((l) => l.filter((x) => x.id !== cur.id));
  }
  if (m.kind === "gift") return (
    <div className="modal" role="dialog" aria-modal="true">
      <div className="modalbox notice note">
        <h3>🎁 שלחו לך כרטיס!</h3>
        {m.entry_title && <p><b translate="no" dir="auto">"{m.entry_title}"</b></p>}
        <p dir="auto" translate="no" style={{ whiteSpace: "pre-wrap" }}>{m.text}</p>
        <div className="row">
          <a className="btn primary" href={`/gift/${m.entry_id}`}>לכרטיס ←</a>
          <button className="btn ghost" data-esc onClick={() => setList((l) => l.filter((x) => x.id !== m.id))}>אחר כך</button>
        </div>
      </div>
    </div>
  );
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
