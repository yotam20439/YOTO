"use client";
import PasswordInput from "./PasswordInput";
import { useState } from "react";

export default function ResetForm({ name, email }: { name: string; email: string }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) return setErr("שתי הסיסמאות לא זהות");
    setErr(""); setBusy(true);
    const r = await fetch("/api/auth/reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "משהו השתבש");
    location.href = "/home?reset=ok";
  }
  return (
    <form className="panel" onSubmit={save}>
      <p>{`היי ${name}, נכנסת דרך Yoto. בוחרים סיסמה חדשה למשתמש ${email}:`}</p>
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <label>סיסמה חדשה <span className="muted small">(לפחות 6 תווים)</span></label>
      <PasswordInput required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} dir="ltr" autoComplete="new-password" />
      <label>שוב, לאימות</label>
      <PasswordInput required value={pw2} onChange={(e) => setPw2(e.target.value)} dir="ltr" autoComplete="new-password" />
      {err && <div className="err">{err}</div>}
      <button className="btn primary big" style={{ width: "100%", marginTop: 16 }} disabled={busy}>{busy ? <span className="spin" /> : "שמירה והתחברות"}</button>
    </form>
  );
}
