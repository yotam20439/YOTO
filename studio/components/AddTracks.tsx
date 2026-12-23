"use client";
import { useRef, useState } from "react";
import { useUploadFill } from "./UploadFill";
import Ico from "./Ico";

type F = { title: string; url: string; duration: number; bytes: number; from: string };
type Up = { key: string; name: string; size: number; pct: number; pathname?: string; error?: string };
const fmt = (s: number) => (s ? `${Math.max(1, Math.round(s / 60))} דק׳` : "");

/** Card editor: add more tracks to this card, from links (pick which) or files from the device. */
export default function AddTracks({ cardId, onAdded }: { cardId: string; onAdded: (jobId: string, n: number) => void }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState("");
  const [found, setFound] = useState<F[] | null>(null);
  const [pick, setPick] = useState<Set<number>>(new Set());
  const [notes, setNotes] = useState<string[]>([]);
  const [room, setRoom] = useState(100);
  const [ups, setUps] = useState<Up[]>([]);
  const fill = useUploadFill(ups);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const done = ups.filter((u) => u.pathname);
  const uploading = ups.some((u) => !u.pathname && !u.error);
  const count = pick.size + done.length;

  async function read() {
    setErr(""); setBusy("read"); setFound(null);
    const r = await fetch(`/api/cards/${cardId}/add`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links, preview: true }) });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setErr(d.error || "משהו השתבש");
    setFound(d.found || []); setNotes(d.notes || []); setRoom(d.room ?? 100);
    // a single file or a short list: everything picked; a long podcast: nothing picked, the user chooses
    setPick(new Set((d.found || []).length <= 5 ? (d.found || []).map((_: any, i: number) => i) : []));
  }
  async function addFiles(list: FileList) {
    const me = await fetch("/api/me").then((r) => r.json()).catch(() => null);
    if (!me?.id) return setErr("צריך להתחבר מחדש");
    const files = [...list].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f.name));
    if (!files.length) return setErr("אפשר להעלות רק קבצי שמע: MP3, M4A, WAV, OGG או FLAC.");
    const { uploadFile } = await import("@/lib/upload-client");
    for (const f of files) {
      const key = Math.random().toString(36).slice(2);
      if (f.size > 100 * 1024 * 1024) { setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0, error: "גדול מ-100MB" }]); continue; }
      setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0 }]);
      const safe = f.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-80);
      uploadFile(`u/${me.id}/${safe}`, f, { contentType: f.type || "audio/mpeg",
        onProgress: (p) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: p } : x))) })
        .then((b) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: 100, pathname: b.pathname } : x))))
        .catch(() => setUps((u) => u.map((x) => (x.key === key ? { ...x, error: "ההעלאה נכשלה" } : x))));
    }
  }
  async function add() {
    setErr(""); setBusy("add");
    const items = (found || []).filter((_, i) => pick.has(i));
    const r = await fetch(`/api/cards/${cardId}/add`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ items, files: done.map((u) => ({ pathname: u.pathname, name: u.name, size: u.size })) }) });
    const d = await r.json().catch(() => ({}));
    setBusy("");
    if (!r.ok) return setErr(d.error || "משהו השתבש");
    onAdded(d.jobId, d.added);
  }
  const toggle = (i: number) => setPick((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });

  if (!open) return <button className="btn ghost" style={{ marginTop: 12 }} onClick={() => setOpen(true)}><Ico n="plus" />להוסיף רצועות לכרטיס</button>;
  return (
    <div className="addtracks">
      <h3 style={{ marginTop: 0 }}><Ico n="plus" />להוסיף רצועות</h3>
      <p className="muted small">הרצועות החדשות יצטרפו בסוף הכרטיס, והכרטיס יתעדכן בנגן. אפשר לשנות את הסדר אחר כך.</p>
      <label htmlFor="at-links"><Ico n="link" />קישורים</label>
      <textarea id="at-links" value={links} onChange={(e) => setLinks(e.target.value)} placeholder={"https://podcasts.apple.com/...\nhttps://.../song.mp3"} rows={2} />
      <button className="btn ghost" disabled={!links.trim() || busy === "read"} onClick={read}>{busy === "read" ? <><span className="spin" role="img" aria-label="טוען" /> קוראים את הקישורים…</> : <><Ico n="search" />למצוא רצועות</>}</button>
      {notes.map((n, i) => <p key={i} className="note small">{n}</p>)}
      {found && (found.length ? <>
        <div className="row between" style={{ marginTop: 10 }}><b className="small">{`נמצאו ${found.length} רצועות. סמנו מה להוסיף:`}</b>
          <span className="small"><button className="linkbtn" onClick={() => setPick(new Set(found.slice(0, room).map((_, i) => i)))}>הכול</button> · <button className="linkbtn" onClick={() => setPick(new Set())}>כלום</button></span></div>
        <ul className="tracks pickable">{found.map((t, i) => (
          <li key={i} onClick={() => toggle(i)} className={pick.has(i) ? "on" : ""}><input type="checkbox" aria-label={t.title} checked={pick.has(i)} readOnly style={{ width: "auto" }} /><span className="t" dir="auto">{t.title}</span><span className="dur">{fmt(t.duration)}</span></li>
        ))}</ul>
      </> : <p className="small muted">לא נמצאו רצועות חדשות בקישורים האלה (או שהן כבר בכרטיס).</p>)}
      <label><Ico n="folder" />או קבצים מהמכשיר</label>
      <button className={`btn ghost${fill.cls}`} style={fill.style} onClick={() => fileRef.current?.click()}><span className="uplbl">{fill.active ? fill.label : fill.done ? <><Ico n="check" />הועלו</> : <><Ico n="folder" />לבחור קבצים</>}</span></button>{fill.live}
      <input ref={fileRef} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
      {ups.length > 0 && <ul className="tracks">{ups.map((u) => <li key={u.key}><span className="t" dir="auto">{u.name}</span><span className="dur">{u.error || (u.pathname ? "✓" : `${Math.round(u.pct)}%`)}</span></li>)}</ul>}
      {count > room && <p className="err" role="alert">{`בכרטיס נשאר מקום ל-${room} רצועות. הורידו כמה מהסימון.`}</p>}
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" disabled={!count || count > room || uploading || busy === "add"} onClick={add}>
          {busy === "add" ? <span className="spin" role="img" aria-label="טוען" /> : uploading ? "מחכים שההעלאה תסתיים…" : count ? `להוסיף ${count} ${count === 1 ? "רצועה" : "רצועות"} לכרטיס` : "להוסיף לכרטיס"}
        </button>
        <button className="btn ghost" onClick={() => setOpen(false)}>ביטול</button>
      </div>
    </div>
  );
}
