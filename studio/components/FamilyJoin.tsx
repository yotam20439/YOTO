"use client";
import { useState } from "react";
import Ico from "./Ico";

export default function FamilyJoin({ token, owner, already }: { token: string; owner: string; already: boolean }) {
  const [st, setSt] = useState(already ? "ok" : "");
  async function join() {
    setSt("…");
    const r = await fetch("/api/family/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
    const d = await r.json().catch(() => ({}));
    setSt(r.ok ? "ok" : d.error || "משהו השתבש");
  }
  if (st === "ok") return <>
    <div className="okbox"><Ico n="check" />את/ה בחשבון המשפחתי של <b translate="no">{owner}</b>. הכרטיסים שתיצרו יעלו ל-Yoto של המשפחה.</div>
    <a className="btn primary big" href="/new">ליצור כרטיס</a>
  </>;
  return <>
    {st && st !== "…" && <div className="err" role="alert">{st}</div>}
    <button className="btn primary big" onClick={join} disabled={st === "…"}>{st === "…" ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="heart" />להצטרף למשפחה</>}</button>
  </>;
}
