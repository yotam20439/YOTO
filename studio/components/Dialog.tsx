"use client";
import { useEffect, useRef, useState } from "react";
import Ico from "./Ico";

/**
 * The site's own popups, in place of the browser's confirm / alert / prompt (which look like the phone or computer,
 * not like the site). Call ask(), tell() or askText() from anywhere; <Dialogs /> in the layout shows them one at a time.
 */
type Req =
  | { kind: "ask"; text: string; ok: string; cancel: string; danger: boolean; done: (v: boolean) => void }
  | { kind: "tell"; text: string; ok: string; done: () => void }
  | { kind: "text"; text: string; ok: string; cancel: string; value: string; done: (v: string | null) => void };

let queue: Req[] = [];
let listener: ((q: Req[]) => void) | null = null;
const push = (r: Req) => { queue = [...queue, r]; listener?.(queue); };
const pop = () => { queue = queue.slice(1); listener?.(queue); };

/** Yes or no. Resolves true when confirmed. danger: a red confirm button, for things that can't be undone. */
export function ask(text: string, o: { ok?: string; cancel?: string; danger?: boolean } = {}): Promise<boolean> {
  if (!listener) return Promise.resolve(window.confirm(text));
  return new Promise((done) => push({ kind: "ask", text, ok: o.ok || "אישור", cancel: o.cancel || "ביטול", danger: !!o.danger, done }));
}
/** A message with one button. */
export function tell(text: string, o: { ok?: string } = {}): Promise<void> {
  if (!listener) { window.alert(text); return Promise.resolve(); }
  return new Promise((done) => push({ kind: "tell", text, ok: o.ok || "הבנתי", done }));
}
/** A question with a text box. Resolves the text, or null when cancelled. */
export function askText(text: string, value = "", o: { ok?: string; cancel?: string } = {}): Promise<string | null> {
  if (!listener) return Promise.resolve(window.prompt(text, value));
  return new Promise((done) => push({ kind: "text", text, value, ok: o.ok || "אישור", cancel: o.cancel || "ביטול", done }));
}

export default function Dialogs() {
  const [q, setQ] = useState<Req[]>([]);
  const [val, setVal] = useState("");
  const okRef = useRef<HTMLButtonElement>(null);
  const inRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { listener = setQ; setQ(queue); return () => { listener = null; }; }, []);
  const cur = q[0];
  useEffect(() => {
    if (!cur) return;
    if (cur.kind === "text") { setVal(cur.value); setTimeout(() => inRef.current?.focus(), 0); }
    else setTimeout(() => okRef.current?.focus(), 0);
  }, [cur]);
  if (!cur) return null;
  const close = (yes: boolean) => {
    if (cur.kind === "ask") cur.done(yes);
    else if (cur.kind === "tell") cur.done();
    else cur.done(yes ? val : null);
    pop();
  };
  return (
    <div className="modal dlg" role="dialog" aria-modal="true" aria-labelledby="dlg-t"
      onClick={(x) => { if (x.target === x.currentTarget) close(false); }}
      onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
      <div className={`modalbox dlgbox${cur.kind === "ask" && cur.danger ? " danger" : ""}`}>
        <p id="dlg-t" className="dlgtext">{cur.text}</p>
        {cur.kind === "text" && <textarea ref={inRef} rows={3} value={val} onChange={(e) => setVal(e.target.value)} dir="auto"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); close(true); } }} />}
        <div className="row dlgbtns">
          <button ref={okRef} className={`btn ${cur.kind === "ask" && cur.danger ? "danger" : "primary"}`} onClick={() => close(true)}>
            {cur.kind === "ask" && cur.danger && <Ico n="warn" />}{cur.ok}
          </button>
          {cur.kind !== "tell" && <button className="btn ghost" onClick={() => close(false)}>{cur.cancel}</button>}
        </div>
      </div>
    </div>
  );
}
