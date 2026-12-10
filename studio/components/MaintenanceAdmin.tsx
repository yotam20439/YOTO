"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { ask } from "./Dialog";

/** Owner: close the site for maintenance (everyone else sees a maintenance page), or open it again. */
export default function MaintenanceAdmin() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { fetch("/api/admin/maintenance").then((r) => (r.ok ? r.json() : null)).then((d) => d && setOn(!!d.on)); }, []);
  if (on === null) return null;
  const flip = async () => {
    if (!on && !await ask("לסגור את האתר לכולם חוץ ממך?", { ok: "לסגור את האתר", danger: true })) return;
    setBusy(true);
    const r = await fetch("/api/admin/maintenance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on: !on }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) setOn(!!d.on);
  };
  return (
    <div className="panel" style={on ? { borderColor: "#e0a030" } : undefined}>
      <h3 style={{ marginTop: 0 }}><Ico n="warn" />מצב תחזוקה {on ? "– פעיל" : ""}</h3>
      <p className="muted small">{on
        ? "האתר סגור: כל מי שנכנס רואה דף תחזוקה, חוץ ממך. כרטיסים שכבר בנגנים ממשיכים לעבוד, וגם העבודה ברקע ממשיכה כשאתה נכנס."
        : "סוגר את האתר לכולם חוץ ממך, עם דף \"האתר בתחזוקה\". כרטיסים שכבר בנגנים ממשיכים לעבוד."}</p>
      <button className={`btn ${on ? "primary" : "ghost"}`} disabled={busy} onClick={flip}>{on ? "לפתוח את האתר" : "להעביר לתחזוקה"}</button>
    </div>
  );
}
