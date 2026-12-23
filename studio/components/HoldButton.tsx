"use client";
import { useRef, useState } from "react";

/**
 * Delete by holding: a fill sweeps across in 1.2s and the action runs only when it completes; letting go early
 * drains it back. A plain tap (or Enter without holding) opens the usual confirm instead, so nobody is stuck.
 */
export default function HoldButton({ onDone, onTap, label = "החזיקו למחיקה", title, className = "", children }:
  { onDone: () => void | Promise<void>; onTap: () => void; label?: string; title?: string; className?: string; children?: React.ReactNode }) {
  const [state, setState] = useState<"" | "holding" | "done">("");
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  const started = useRef(0);
  const fired = useRef(false);
  const HOLD = 1200;
  const down = () => {
    if (state === "done") return;
    fired.current = false; started.current = Date.now(); setState("holding");
    t.current = setTimeout(async () => { fired.current = true; setState("done"); await onDone(); }, HOLD);
  };
  const up = () => {
    if (t.current) clearTimeout(t.current);
    t.current = null;
    if (fired.current) return;
    const short = Date.now() - started.current < 250;
    setState("");
    if (short && started.current) onTap();
    started.current = 0;
  };
  const cancel = () => { if (t.current) clearTimeout(t.current); t.current = null; if (!fired.current) setState(""); started.current = 0; };
  return (
    <button type="button" className={`holdbtn ${className}${state ? ` ${state}` : ""}`} title={title || "החזיקו לחוץ כדי למחוק, או הקישו פעם אחת לאישור רגיל"}
      aria-label={`${label}. הקשה אחת פותחת אישור`}
      onPointerDown={(e) => { if (e.button === 0) { (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); down(); } }}
      onPointerUp={up} onPointerCancel={cancel} onPointerLeave={() => state === "holding" && cancel()}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat) { e.preventDefault(); down(); } }}
      onKeyUp={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); up(); } }}>
      <span className="holdfill" aria-hidden="true" />
      <span className="holdlbl">{children}</span>
      <span className="sr-only" aria-live="assertive">{state === "done" ? "נמחק" : ""}</span>
    </button>
  );
}
