"use client";
import { useState } from "react";
import Ico from "./Ico";

/** Opens the payment link (Bit) in a new tab; the tap itself is only counted. */
export default function SupportButton({ label = "לתמוך ב-Bit", big = false }: { label?: string; big?: boolean }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    // the tab opens right away (phones block windows opened after a wait), then gets the link
    const w = window.open("", "_blank");
    try {
      const d = await fetch("/api/support", { method: "POST" }).then((r) => r.json());
      if (d.url) { if (w) w.location.href = d.url; else location.href = d.url; } else w?.close();
    } catch { w?.close(); } finally { setBusy(false); }
  };
  return <button className={`btn primary${big ? " big" : ""}`} onClick={go} disabled={busy}><Ico n="heart" />{label}</button>;
}
