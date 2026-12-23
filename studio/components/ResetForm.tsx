"use client";
import NewPassword from "./NewPassword";
import { pwChecks } from "@/lib/pwrules";
import { useState } from "react";

export default function ResetForm({ name, email }: { name: string; email: string }) {
  const [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!pwChecks(pw, pw2).ok) return setErr(pw !== pw2 ? "שתי הסיסמאות לא זהות" : "הסיסמה עוד לא עומדת בכל הדרישות");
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
      <NewPassword pw={pw} setPw={setPw} pw2={pw2} setPw2={setPw2} label="סיסמה חדשה" />
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn primary big" style={{ width: "100%", marginTop: 16 }} disabled={busy || !pwChecks(pw, pw2).ok}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "שמירה והתחברות"}</button>
    </form>
  );
}
