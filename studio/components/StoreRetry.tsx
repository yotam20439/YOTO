"use client";
import { useState } from "react";

export default function StoreRetry() {
  const [msg, setMsg] = useState("");
  return (
    <p className="small">
      <button className="btn ghost sm" onClick={async () => {
        setMsg("מתחיל…");
        const r = await fetch("/api/library/store", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ retry: true }) });
        setMsg(r.ok ? "התחיל לשמור ברקע. רעננו בעוד כמה דקות." : "לא הצליח");
      }}>לנסות לשמור שוב את מה שלא נשמר</button> <span className="muted">{msg}</span>
    </p>
  );
}
