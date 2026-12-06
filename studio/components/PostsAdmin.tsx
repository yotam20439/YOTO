"use client";
import { useState } from "react";
import Ico from "./Ico";

type Post = { id: number; title: string; body: string | null; icon: string | null; url: string | null; created_at: string };
const ICONS = ["bell", "sparkle", "party", "mic", "books", "headphones", "gift", "heart", "star", "moon", "bulb", "calendar", "menorah", "note", "warn"];
const when = (d: string) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** Admin: write a post for everyone's "what's new" stack (and optionally push it). */
export default function PostsAdmin({ posts }: { posts: Post[] }) {
  const [list, setList] = useState(posts);
  const [f, setF] = useState({ title: "", body: "", icon: "bell", url: "", push: false });
  const [st, setSt] = useState("");
  async function send() {
    if (!f.title.trim()) return setSt("צריך כותרת");
    if (!confirm(f.push ? "לפרסם ולשלוח התראה לכל מי שהפעיל התראות?" : "לפרסם לכולם בעמוד הבית?")) return;
    setSt("…");
    const r = await fetch("/api/admin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setSt(d.error || "משהו השתבש");
    setList((l) => [{ id: d.id, title: f.title, body: f.body, icon: f.icon, url: f.url || null, created_at: new Date().toISOString() }, ...l]);
    setF({ title: "", body: "", icon: "bell", url: "", push: false });
    setSt(f.push ? `פורסם, והתראה נשלחה ל-${d.sent} מכשירים.` : "פורסם.");
  }
  async function del(id: number) {
    if (!confirm("למחוק את הפרסום? הוא ייעלם מעמוד הבית של כולם.")) return;
    await fetch("/api/admin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ delete: id }) });
    setList((l) => l.filter((p) => p.id !== id));
  }
  return (
    <>
      <div className="msgbox">
        <input type="text" placeholder="כותרת, למשל: נומי – פרק 2 יצא!" value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea rows={3} placeholder="כמה מילים (לא חובה)" value={f.body} maxLength={400} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <input type="text" dir="ltr" placeholder="קישור (לא חובה): /c/... או https://..." value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {ICONS.map((n) => <button key={n} type="button" className={`agechip${f.icon === n ? " on" : ""}`} onClick={() => setF({ ...f, icon: n })} aria-label={n}><Ico n={n} size={22} /></button>)}
        </div>
        <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={f.push} onChange={(e) => setF({ ...f, push: e.target.checked })} />לשלוח גם כהתראה לטלפון</label>
        {st && <p className="small">{st}</p>}
        <button className="btn primary" onClick={send}><Ico n="send" />לפרסם</button>
      </div>
      <ul className="small replist" style={{ marginTop: 14 }}>
        {list.map((p) => <li key={p.id} className="row between"><span><Ico n={p.icon || "bell"} /><b dir="auto">{p.title}</b> <span className="muted">· {when(p.created_at)}</span></span><button className="linkbtn" onClick={() => del(p.id)}><Ico n="trash" /></button></li>)}
        {!list.length && <li className="muted">עוד אין פרסומים.</li>}
      </ul>
    </>
  );
}
