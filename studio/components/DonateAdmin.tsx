"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

/** Admin: the payment link (Bit) behind "support the site". Empty = no button anywhere. */
export default function DonateAdmin() {
  const [url, setUrl] = useState("");
  const [clicks, setClicks] = useState(0);
  const [msg, setMsg] = useState("");
  useEffect(() => { fetch("/api/admin/donate").then((r) => r.json()).then((d) => { setUrl(d.url || ""); setClicks(d.clicks30 || 0); }); }, []);
  const save = async () => {
    setMsg("");
    const r = await fetch("/api/admin/donate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
    const d = await r.json().catch(() => ({}));
    setMsg(r.ok ? (d.url ? "נשמר. הכפתור מופיע בפוטר ובעמוד /support." : "הוסר. הכפתור לא מופיע.") : d.error || "נכשל");
  };
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}><Ico n="heart" />תמיכה באתר (Bit)</h3>
      <p className="muted small">מדביקים קישור לתשלום ב-Bit (או אפליקציה אחרת). כל עוד אין קישור, לא מופיע כפתור תמיכה באתר. לחיצות ב-30 הימים האחרונים: <b>{clicks}</b></p>
      <div className="row" style={{ gap: 8 }}>
        <input type="url" dir="ltr" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." style={{ flex: 1 }} />
        <button className="btn primary" onClick={save}><Ico n="save" />שמירה</button>
      </div>
      {msg && <p className="small" style={{ margin: "6px 0 0" }}>{msg}</p>}
    </div>
  );
}
