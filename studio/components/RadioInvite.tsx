"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Ico from "./Ico";
import { tell } from "./Dialog";

const post = (b: any) => fetch("/api/radio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
const LATER = "ys_radio_later"; // "not now": not asked again on this visit

/** "Want to try the radio?", for someone the admin invited. A popup on the site, or (inline) the radio page itself. */
export default function RadioInvite({ text, inline }: { text: string; inline?: boolean }) {
  const [open, setOpen] = useState(!!inline), [busy, setBusy] = useState(false), path = usePathname();
  useEffect(() => {
    if (inline || path === "/radio") return;
    try { if (sessionStorage.getItem(LATER)) return; } catch {}
    // one popup at a time: wait for the others to close
    const t = setInterval(() => { if (!document.querySelector(".modal, .a2hs, .cookiebar, .navload")) { setOpen(true); clearInterval(t); } }, 1500);
    return () => clearInterval(t);
  }, [inline, path]);
  if (!open || (!inline && path === "/radio")) return null;
  const later = () => { setOpen(false); try { sessionStorage.setItem(LATER, "1"); } catch {} };
  async function reply(yes: boolean) {
    setBusy(true);
    const r = await post({ answer: yes ? "yes" : "no" }).catch(() => null);
    if (!r?.ok) { setBusy(false); return void tell((await r?.json().catch(() => null))?.error || "משהו השתבש"); }
    if (yes) { location.href = "/radio"; return; }
    if (inline) { location.href = "/"; return; }
    setOpen(false);
  }
  const body = <>
    <h3><Ico n="headphones" />רוצים לנסות את הרדיו לילדים?</h3>
    <p dir="auto" translate="no" style={{ whiteSpace: "pre-wrap" }}>{text}</p>
    <p className="muted small">אם תסכימו, נספור כמה הקשבתם באתר כדי לשפר את הרדיו. אפשר להפסיק בכל רגע.</p>
    <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
      <button className="btn primary" disabled={busy} onClick={() => reply(true)}><Ico n="play" />רוצה לנסות</button>
      <button className="btn ghost" disabled={busy} onClick={() => reply(false)}>לא תודה</button>
    </div>
  </>;
  if (inline) return <div className="panel radiopage">{body}</div>;
  return <div className="modal" role="dialog" aria-modal="true"><div className="modalbox notice"><button className="x" data-esc onClick={later} aria-label="לא עכשיו">✕</button>{body}</div></div>;
}

const RATE: [number, string, string][] = [[3, "party", "מעולה"], [2, "check", "בסדר"], [1, "sad", "לא משהו"]];
const WHERE: [string, string][] = [["phone", "טלפון"], ["computer", "מחשב"], ["yoto", "נגן יוטו"]];

/** What the people trying the radio think: a face, where they listened, and a few words. */
export function RadioFeedback({ tester }: { tester: boolean }) {
  const [rating, setRating] = useState(0), [places, setPlaces] = useState<string[]>([]), [text, setText] = useState(""), [st, setSt] = useState(""), [sent, setSent] = useState(false);
  async function send() {
    setSt("busy");
    const r = await post({ feedback: { rating, places, text } }).catch(() => null);
    if (!r?.ok) return setSt((await r?.json().catch(() => null))?.error || "משהו השתבש");
    setSt(""); setSent(true); setRating(0); setPlaces([]); setText("");
  }
  return (
    <div className="panel" id="feedback">
      <h2><Ico n="chat" />מה דעתכם?</h2>
      {sent ? <><p className="okbox" role="status">תודה! הפידבק הגיע אלינו.</p><button className="btn ghost small" onClick={() => setSent(false)}>לכתוב עוד</button></> : <>
        <p>הרדיו בבדיקה, וכל מילה עוזרת: מה הילדים אהבו, מה היה מוזר ומה חסר.</p>
        <div className="row" role="group" aria-label="איך הרדיו?" style={{ gap: 8, flexWrap: "wrap" }}>{RATE.map(([v, i, l]) => <button key={v} className={`btn ghost radiorate${rating === v ? " on" : ""}`} aria-pressed={rating === v} onClick={() => setRating(rating === v ? 0 : v)}><Ico n={i} size={24} />{l}</button>)}</div>
        <p style={{ margin: "14px 0 6px" }}><b>איפה הקשבתם?</b></p>
        <div className="row" role="group" aria-label="איפה הקשבתם?" style={{ gap: 8, flexWrap: "wrap" }}>{WHERE.map(([v, l]) => <button key={v} className={`btn ghost small radiorate${places.includes(v) ? " on" : ""}`} aria-pressed={places.includes(v)} onClick={() => setPlaces((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))}>{l}</button>)}</div>
        <textarea aria-label="כמה מילים על הרדיו" placeholder="כמה מילים, אם בא לכם" rows={3} maxLength={1000} dir="auto" value={text} onChange={(e) => setText(e.target.value)} style={{ marginTop: 14 }} />
        {st && st !== "busy" && <div className="err" role="alert">{st}</div>}
        <button className="btn primary" disabled={st === "busy" || (!rating && !text.trim())} onClick={send}><Ico n="send" />שליחה</button>
      </>}
      {tester && <p className="small muted" style={{ marginBottom: 0 }}>לא מתאים לכם? <a href="#" role="button" onClick={async (e) => {
        e.preventDefault();
        const { ask } = await import("./Dialog");
        if (await ask("להפסיק להשתתף בבדיקת הרדיו? הנגן ייעלם מהאתר שלכם.", { ok: "להפסיק" }) && (await post({ answer: "no" })).ok) { (await import("@/lib/radio")).radioOff(); location.href = "/"; }
      }}>להפסיק להשתתף</a></p>}
    </div>
  );
}
