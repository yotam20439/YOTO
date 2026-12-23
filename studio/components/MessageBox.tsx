"use client";
import { useState } from "react";
import Ico from "./Ico";
import { ask } from "./Dialog";

/** Admin: write to one user. A warning before blocking, or a plain note. Optionally take the reported card out too. */
export function warningText(name: string, title?: string) {
  return title
    ? `שלום ${name},\nהכרטיס "${title}" ששיתפת בספרייה דווח כלא מתאים, ובדקנו שזה נכון, אז הורדנו אותו מהספרייה.\nכדי שהספרייה תישאר בטוחה לכל הילדים, נבקש לשתף רק תוכן שמתאים לילדים ושמותר לך לשתף.\nאם זה יקרה שוב, נצטרך לחסום את החשבון. תודה על ההבנה!`
    : `שלום ${name},\nקיבלנו דיווחים על תוכן ששיתפת, ובדקנו שהם נכונים.\nכדי שהספרייה תישאר בטוחה לכל הילדים, נבקש לשתף רק תוכן שמתאים לילדים ושמותר לך לשתף.\nאם זה יקרה שוב, נצטרך לחסום את החשבון. תודה על ההבנה!`;
}

export default function MessageBox({ userId, name, entryId, entryTitle, warning, onSent }: { userId: string; name: string; entryId?: string; entryTitle?: string; warning?: string; onSent?: () => void }) {
  const [kind, setKind] = useState<"warning" | "note">("warning");
  const [text, setText] = useState(warning ?? warningText(name, entryTitle));
  const [remove, setRemove] = useState(!!entryId);
  const [st, setSt] = useState<"" | "busy" | "sent" | string>("");
  async function send() {
    if (!await ask(`לשלוח ל${name}? ${kind === "warning" ? "אזהרה" : "הודעה"}${remove && entryId ? " ולהוריד את הכרטיס מהספרייה" : ""}.`)) return;
    setSt("busy");
    const r = await fetch("/api/admin/message", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, text, kind, entryId, remove: remove && !!entryId }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setSt(d.error || "משהו השתבש");
    setSt("sent"); onSent?.();
  }
  if (st === "sent") return <div className="okbox small"><Ico n="check" />נשלח. {name} יקבל/תקבל התראה לטלפון (אם הפעיל/ה), ויראה/תראה את ההודעה בכניסה הבאה לאתר עד שילחץ/תלחץ "הבנתי".</div>;
  return (
    <div className="msgbox">
      <div className="row" style={{ gap: 6 }}>
        <button className={`agechip${kind === "warning" ? " on" : ""}`} onClick={() => { setKind("warning"); setText(warning ?? warningText(name, entryTitle)); }}><Ico n="warn" />אזהרה</button>
        <button className={`agechip${kind === "note" ? " on" : ""}`} onClick={() => { setKind("note"); setText(`שלום ${name},\n`); }}><Ico n="mail" />הודעה רגילה</button>
      </div>
      <textarea aria-label="ההודעה" value={text} onChange={(e) => setText(e.target.value)} rows={6} dir="auto" />
      {entryId && <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} style={{ width: "auto" }} />להוריד גם את הכרטיס מהספרייה</label>}
      {st && st !== "busy" && <div className="err" role="alert">{st}</div>}
      <button className="btn primary" disabled={st === "busy" || !text.trim()} onClick={send}>{st === "busy" ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="send" />לשלוח</>}</button>
    </div>
  );
}
