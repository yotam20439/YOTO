"use client";
import { useEffect, useRef, useState } from "react";

type Up = { pct: number; pathname?: string; error?: string };

/**
 * Turns the file-picking button into its own progress bar while files upload: the real average progress
 * of the files still on their way, then "הועלו ✓" for a moment. Screen readers hear it at most every 25%.
 */
export function useUploadFill(ups: Up[]) {
  const going = ups.filter((u) => !u.pathname && !u.error);
  const pct = going.length ? Math.round(going.reduce((a, u) => a + (u.pct || 0), 0) / going.length) : 0;
  const [done, setDone] = useState(false);
  const was = useRef(0);
  useEffect(() => {
    if (going.length) { was.current = going.length; setDone(false); return; }
    if (was.current) {
      const ok = ups.some((u) => u.pathname);
      was.current = 0;
      if (!ok) return;
      setDone(true);
      const t = setTimeout(() => setDone(false), 1500);
      return () => clearTimeout(t);
    }
  }, [going.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const step = Math.floor(pct / 25) * 25;
  const say = going.length ? `מעלה ${going.length === 1 ? "קובץ" : `${going.length} קבצים`}: ${step}%` : done ? "הקבצים הועלו" : "";
  return {
    active: going.length > 0, done, pct,
    cls: going.length ? " upfill going" : done ? " upfill done" : "",
    style: { ["--p" as any]: String(Math.min(pct, 100) / 100) },
    label: going.length ? `מעלה ${going.length === 1 ? "קובץ" : `${going.length} קבצים`} · ${pct}%` : "",
    live: <span className="sr-only" aria-live="polite">{say}</span>,
  };
}
