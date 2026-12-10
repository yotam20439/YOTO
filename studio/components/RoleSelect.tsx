"use client";
import { useState } from "react";
import Ico from "./Ico";
import { ask } from "./Dialog";

/** Admin, on a user's page: what this person may do on the site. */
export default function RoleSelect({ userId, name, role }: { userId: string; name: string; role: string | null }) {
  const [r, setR] = useState(role || "");
  const [msg, setMsg] = useState("");
  if (role === "owner") return <p className="small"><Ico n="lock" />מנהל/ת ראשי/ת של האתר (מוגדר ב-Vercel)</p>;
  async function set(v: string) {
    const label = v === "admin" ? "אדמין (גישה לכל עמוד האדמין)" : v === "librarian" ? "מנהל/ת ספרייה" : "משתמש/ת רגיל/ה";
    if (!await ask(`לשנות את ${name} ל${label}?`)) return;
    const res = await fetch("/api/admin/role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ userId, role: v || null }) });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setMsg(d.error || "משהו השתבש");
    setR(v); setMsg("נשמר");
  }
  return (
    <div className="row" style={{ gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      {[["", "משתמש/ת רגיל/ה", "user"], ["librarian", "מנהל/ת ספרייה", "books"], ["admin", "אדמין", "lock"]].map(([v, l, ic]) => (
        <button key={v} type="button" className={`agechip${r === v ? " on" : ""}`} onClick={() => r !== v && set(v)}><Ico n={ic} />{l}</button>
      ))}
      {msg && <span className="small muted">{msg}</span>}
    </div>
  );
}
