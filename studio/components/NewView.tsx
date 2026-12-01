"use client";
import { Px } from "./Doodles";
import { useRef, useState } from "react";

type Up = { key: string; name: string; size: number; pct: number; pathname?: string; error?: string; ctl?: AbortController };
const MB = (n: number) => (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + "MB";

export default function NewView({ yoto, uid }: { yoto: boolean; uid: string }) {
  const [links, setLinks] = useState("");
  const [ups, setUps] = useState<Up[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const yt = /youtu/i.test(links);
  const sp = /open\.spotify\.com\/(track|album|playlist|artist)/i.test(links);
  const uploading = ups.some((u) => !u.pathname && !u.error);
  const done = ups.filter((u) => u.pathname);

  async function addFiles(list: FileList | File[]) {
    const files = [...list].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac|mp4)$/i.test(f.name));
    if (!files.length) return setErr("אפשר להעלות רק קבצי שמע: MP3, M4A, WAV, OGG או FLAC.");
    setErr("");
    const { upload } = await import("@vercel/blob/client");
    for (const f of files) {
      const key = Math.random().toString(36).slice(2);
      if (f.size > 100 * 1024 * 1024) { setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0, error: "גדול מ-100MB" }]); continue; }
      const ctl = new AbortController();
      setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0, ctl }]);
      const safe = f.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-80);
      upload(`u/${uid}/${safe}`, f, {
        access: "private", handleUploadUrl: "/api/uploads", multipart: f.size > 20 * 1024 * 1024, abortSignal: ctl.signal,
        contentType: f.type || "audio/mpeg",
        onUploadProgress: (p) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: p.percentage } : x))),
      })
        .then((b) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: 100, pathname: b.pathname } : x))))
        .catch((e) => setUps((u) => u.map((x) => (x.key === key ? { ...x, error: ctl.signal.aborted ? "בוטל" : "ההעלאה נכשלה" } : x))));
    }
  }
  const removeUp = (key: string) => setUps((u) => { u.find((x) => x.key === key)?.ctl?.abort(); return u.filter((x) => x.key !== key); });

  async function go() {
    setErr(""); setBusy(true);
    const files = done.map((u) => ({ pathname: u.pathname, name: u.name, size: u.size }));
    const r = await fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links, files }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); return setErr(d.error || "משהו השתבש"); }
    location.href = `/jobs/${d.id}`;
  }
  return (
    <div className="wrap">
      <div className="steps">
        <div className="step now"><div className="b">1</div>קישורים</div>
        <div className="step"><div className="b">2</div>איסוף</div>
        <div className="step"><div className="b">3</div>אישור</div>
        <div className="step"><div className="b">4</div>העלאה</div>
        <div className="step"><div className="b">5</div>מוכן</div>
      </div>
      <h1 className="ttl"><Px name="backpack" size={40} />מה נשים על הכרטיס?</h1>
      <p className="muted">הדביקו קישורים, כל קישור בשורה, או העלו קבצים מהמכשיר. אפשר לערבב.</p>
      {!yoto && <div className="note">לפני שמתחילים צריך לחבר את חשבון ה-Yoto. <a href="/api/yoto/connect?back=/new"><b>חיבור עכשיו</b></a></div>}
      <div className="panel">
        <label style={{ marginTop: 0 }}>🔗 קישורים</label>
        <textarea value={links} onChange={(e) => setLinks(e.target.value)} placeholder={"https://open.spotify.com/show/...\nhttps://www.kan.org.il/content/kids/...\nhttps://www.youtube.com/playlist?list=..."} />
        <div className="chips">
          <span>🎙️ פודקאסט: RSS, Spotify או Apple Podcasts</span><span>📖 עמוד עם סיפורים להאזנה</span><span>🎵 קישור לקובץ MP3</span><span>▶️ יוטיוב: סרטון, פלייליסט, ערוץ</span>
        </div>
        {yt && <div className="note small">▶️ <b>לקישורי יוטיוב</b> צריך את "העוזר" הקטן במחשב שלכם (Windows). בשלב הבא תוכלו להוריד אותו בלחיצה ולהפעיל אותו בלחיצה כפולה.</div>}
        {sp && <div className="note small">🎧 שירים, אלבומים ופלייליסטים מ-Spotify מוגנים בהגנת העתקה, ולכן אי אפשר להוריד אותם. פודקאסטים מ-Spotify כן עובדים. מוזיקה שיש לכם אפשר להעלות כקבצים כאן למטה.</div>}

        <label>📁 קבצים מהמכשיר</label>
        <div className={`dropzone${over ? " over" : ""}`} onClick={() => pick.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
          <b>גררו לכאן קבצי שמע</b>, או לחצו לבחירה מהמחשב או מהטלפון
          <div className="muted small">MP3, M4A, WAV, OGG, FLAC · עד 100MB לקובץ · הקלטות שלכם, שירים שקניתם, סיפורים של סבתא 💛</div>
        </div>
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        {ups.length > 0 && (
          <ul className="tracks uplist">
            {ups.map((u) => (
              <li key={u.key}>
                <span>{u.error ? "⚠️" : u.pathname ? "✅" : "⏫"}</span>
                <span className="t">{u.name}</span>
                <span className="dur">{u.error || (u.pathname ? MB(u.size) : `${Math.round(u.pct)}%`)}</span>
                {!u.pathname && !u.error && <div className="bar" style={{ width: 90 }}><i style={{ width: `${u.pct}%` }} /></div>}
                <button className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => removeUp(u.key)}>✕</button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small">🔒 הקבצים נשמרים באחסון פרטי, ונמחקים מיד אחרי שהם עולים ל-Yoto.</p>
        {err && <div className="err">{err}</div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary big" onClick={go} disabled={busy || uploading || (!links.trim() && !done.length) || !yoto}>
            {busy ? <span className="spin" /> : uploading ? "מחכים שההעלאה תסתיים…" : "מצאו לי את התוכן →"}
          </button>
          <a className="btn ghost" href="/home">ביטול</a>
        </div>
      </div>
      <p className="muted small" style={{ marginTop: 16 }}>שום דבר לא עולה ל-Yoto לפני שתאשרו את רשימת הרצועות.</p>
    </div>
  );
}
