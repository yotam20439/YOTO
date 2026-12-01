"use client";
import { Px } from "./Doodles";
import { useState } from "react";

export default function NewView({ yoto }: { yoto: boolean }) {
  const [links, setLinks] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const yt = /youtu/i.test(links);
  async function go() {
    setErr(""); setBusy(true);
    const r = await fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links }) });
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
      <p className="muted">הדביקו קישור אחד או כמה, כל קישור בשורה. אפשר לערבב סוגים.</p>
      {!yoto && <div className="note">לפני שמתחילים צריך לחבר את חשבון ה-Yoto. <a href="/api/yoto/connect?back=/new"><b>חיבור עכשיו</b></a></div>}
      <div className="panel">
        <textarea value={links} onChange={(e) => setLinks(e.target.value)} placeholder={"https://www.kan.org.il/content/kids/...\nhttps://www.youtube.com/playlist?list=..."} />
        <div className="chips">
          <span>🎙️ פודקאסט (RSS או עמוד הפודקאסט)</span><span>📖 עמוד עם סיפורים להאזנה</span><span>🎵 קובץ MP3</span><span>▶️ יוטיוב: סרטון, פלייליסט, ערוץ</span>
        </div>
        {yt && <div className="note small">▶️ <b>לקישורי יוטיוב</b> צריך את "העוזר" הקטן במחשב שלכם (Windows). בשלב הבא תוכלו להוריד אותו בלחיצה ולהפעיל אותו בלחיצה כפולה.</div>}
        {err && <div className="err">{err}</div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary big" onClick={go} disabled={busy || !links.trim() || !yoto}>{busy ? <span className="spin" /> : "מצאו לי את התוכן →"}</button>
          <a className="btn ghost" href="/home">ביטול</a>
        </div>
      </div>
      <p className="muted small" style={{ marginTop: 16 }}>שום דבר לא עולה ל-Yoto לפני שתאשרו את רשימת הרצועות.</p>
    </div>
  );
}
