"use client";
import { useState } from "react";

export default function Auth({ next = "/home", start }: { next?: string; start?: "signup" | "login" }) {
  const [mode, setMode] = useState<"signup" | "login">(start || (next === "/home" ? "signup" : "login"));
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(""); setBusy(true);
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, name, password }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "משהו השתבש, נסו שוב");
    location.href = next;
  }
  return (
    <form className="panel" onSubmit={submit} style={{ maxWidth: 440, margin: "0 auto" }}>
      <div className="tabs">
        <button type="button" className={mode === "signup" ? "on" : ""} onClick={() => setMode("signup")}>משתמש חדש</button>
        <button type="button" className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>כבר יש לי משתמש</button>
      </div>
      {mode === "signup" && (<><label>איך לקרוא לך?</label><input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="השם שלך" /></>)}
      <label>מייל</label>
      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
      <label>סיסמה {mode === "signup" && <span className="muted small">(לפחות 6 תווים)</span>}</label>
      <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
      {err && <div className="err">{err}</div>}
      <button className="btn primary big" style={{ width: "100%", marginTop: 16 }} disabled={busy}>
        {busy ? <span className="spin" /> : mode === "signup" ? "יוצרים משתמש ומתחילים" : "התחברות"}
      </button>
      <p className="muted small" style={{ marginTop: 10 }}>כל הכרטיסים שתיצרו נשמרים במשתמש שלכם.</p>
    </form>
  );
}
