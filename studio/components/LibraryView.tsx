"use client";
import { useEffect, useState } from "react";
import FlipCard from "./FlipCard";
import { Parade } from "./Doodles";

type Entry = { id: string; title: string; about: string; adds: number; updated_at: number; mine: boolean; kind: "ready" | "links"; youtube: boolean;
  tracks: { title: string; icon: string | null; duration: number }[]; sources: string[] };

export default function LibraryView({ loggedIn, yoto, admin }: { loggedIn: boolean; yoto: boolean; admin: boolean }) {
  const [list, setList] = useState<Entry[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const load = (t = text) => fetch(`/api/library?q=${encodeURIComponent(t)}`).then((r) => r.json()).then((d) => setList(d.cards || [])).catch(() => setList([]));
  useEffect(() => { const h = setTimeout(() => load(text), 250); return () => clearTimeout(h); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [text]);

  async function add(e: Entry) {
    if (!loggedIn) return (location.href = "/?next=/library");
    if (!yoto) return (location.href = "/api/yoto/connect?back=/library");
    setBusy(e.id); setErr("");
    const r = await fetch(`/api/library/${e.id}/add`, { method: "POST" });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return setErr(d.error || "ההוספה נכשלה");
    location.href = `/jobs/${d.jobId}`;
  }
  async function remove(e: Entry) {
    if (!confirm(`להוריד את "${e.title}" מהספרייה? מי שכבר הוסיף אותו ישאיר אותו אצלו.`)) return;
    await fetch(`/api/library/${e.id}`, { method: "DELETE" }); load();
  }
  return (
    <div className="wrap">
      <div className="hero" style={{ paddingTop: 4 }}>
        <Parade names={["chest", "star", "bear", "moon", "rabbit", "notes", "rainbow"]} size={46} />
        <h1>ספריית כרטיסים מוכנים 📚</h1>
        <p className="muted">כרטיסים שאנשים כבר הכינו ושעבדו להם. לוחצים על "להוסיף ל-Yoto שלי", והכרטיס נבנה בחשבון שלכם עם אותם אייקונים ואותה כריכה.</p>
      </div>
      <div className="panel" style={{ padding: 14 }}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="🔍 חיפוש: לילה טוב, שבת, חיות, שירים…" />
      </div>
      {err && <div className="err">{err}</div>}
      {admin && <AdminAdd onDone={() => load()} />}
      {list === null ? <p style={{ textAlign: "center", marginTop: 30 }}><span className="spin" /></p> : list.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <p><b>{text ? "לא נמצא כרטיס כזה." : "הספרייה עוד ריקה."}</b></p>
          <p className="muted small">יצרתם כרטיס שאתם אוהבים? בעמוד העריכה של הכרטיס יש כפתור "🌍 שיתוף בספרייה".</p>
        </div>
      ) : (
        <div className="gallery libgrid">
          {list.map((e) => (
            <FlipCard key={e.id} noEdit coverSrc={`/api/img/library/${e.id}?v=${e.updated_at}`}
              card={{ id: e.id, title: e.title, tracks: e.tracks }}
              emptyBack={e.kind === "links" ? <p className="small" style={{ opacity: .85 }}>הכרטיס נבנה מהמקורות האלה, ותוכלו לבחור את הרצועות לפני שהוא נוצר:<br /><b dir="ltr">{e.sources.join(" · ")}</b></p> : null}
              footer={
                <div className="libfoot">
                  {e.about && <p className="small muted" style={{ margin: "2px 0 8px" }}>{e.about}</p>}
                  <div className="row" style={{ justifyContent: "center", gap: 6, marginBottom: 8 }}>
                    {e.kind === "links" && <span className="pill wait">עם שלב בחירה</span>}
                    {e.youtube && <span className="pill run" title="צריך את תוכנת העזר במחשב">▶️ יוטיוב</span>}
                    {e.adds > 0 && <span className="pill ok">{e.adds} הוסיפו</span>}
                  </div>
                  <button className="btn primary" style={{ width: "100%" }} onClick={() => add(e)} disabled={busy === e.id}>{busy === e.id ? <span className="spin" /> : "➕ להוסיף ל-Yoto שלי"}</button>
                  {(e.mine || admin) && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => remove(e)}>הורדה מהספרייה</button>}
                </div>
              } />
          ))}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 20, textAlign: "center" }}>🔒 בספרייה משותפים רק השמות, האייקונים, הכריכה והקישורים למקורות ציבוריים. קבצים שהעליתם ותמונות אישיות לא משותפים אף פעם.</p>
    </div>
  );
}

/** Admin only: put a card on the shelf from links (for cards made outside the site, e.g. on the computer). */
function AdminAdd({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", about: "", links: "", theme: "" });
  const [msg, setMsg] = useState("");
  async function save() {
    setMsg("");
    const r = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(d.error || "נכשל");
    setF({ title: "", about: "", links: "", theme: "" }); setOpen(false); onDone();
  }
  if (!open) return <p style={{ textAlign: "center" }}><button className="btn ghost" onClick={() => setOpen(true)}>🔒 מנהל: הוספת כרטיס מקישורים</button></p>;
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>הוספת כרטיס לספרייה מקישורים</h3>
      <p className="muted small">לכרטיסים שנוצרו מחוץ לאתר, למשל במחשב. מי שיוסיף אותו יעבור את שלב הבחירה הרגיל.</p>
      <label>שם</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} placeholder="למשל: סיפורים לגיל 3-6" />
      <label>קישורים (כל אחד בשורה)</label><textarea value={f.links} onChange={(e) => setF({ ...f, links: e.target.value })} />
      <label>רקע לכריכה</label>
      <select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>
        <option value="">אוטומטי</option>{["night", "stories", "morning", "sky", "meadow", "sea", "space", "candy", "confetti", "forest", "rainbow", "sunset"].map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      {msg && <div className="err">{msg}</div>}
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={save}>הוספה לספרייה</button><button className="btn ghost" onClick={() => setOpen(false)}>ביטול</button></div>
    </div>
  );
}
