"use client";
import { useEffect, useState } from "react";

/**
 * Accessibility that belongs to the whole site (Israeli standard 5568 / WCAG 2.0 AA):
 * - the "skip to content" link, first on every page;
 * - every popup (.modal, .a2hs): gets a name, takes the focus when it opens, keeps Tab inside, closes with Escape
 *   (through its [data-esc] button or its ✕) and gives the focus back. Popups need nothing of their own for this;
 * - "stop animations" (the footer link), remembered in this browser. Phones set to "reduce motion" get it by themselves.
 */
const POP = ".modal, .a2hs";
const CAN = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]):not([hidden]), select:not([disabled]), textarea:not([disabled]), audio[controls], summary, [tabindex]:not([tabindex="-1"])';
const STILL = "ys_still";
const isStill = () => { try { return localStorage.getItem(STILL) === "1"; } catch { return false; } };

export default function A11y() {
  useEffect(() => {
    if (isStill()) document.documentElement.classList.add("still");
    let cur: HTMLElement | null = null; // the popup that is open now (the last one, if there are two)
    let back: HTMLElement | null = null; // what had the focus before it
    let n = 0;
    const top = () => { const l = document.querySelectorAll<HTMLElement>(POP); return l[l.length - 1] || null; };
    const sync = () => {
      const m = top();
      if (m === cur) return;
      cur = m;
      if (!m) {
        if (back?.isConnected && (document.activeElement === document.body || !document.activeElement)) back.focus({ preventScroll: true });
        return;
      }
      if (!m.hasAttribute("aria-label") && !m.hasAttribute("aria-labelledby")) {
        const h = m.querySelector<HTMLElement>("h2, h3, b");
        if (h) { h.id ||= `pop-t${++n}`; m.setAttribute("aria-labelledby", h.id); }
      }
      if (!m.contains(document.activeElement)) {
        const box = (m.firstElementChild as HTMLElement) || m;
        box.tabIndex = -1;
        box.focus({ preventScroll: true });
      }
    };
    const mo = new MutationObserver(sync);
    mo.observe(document.body, { childList: true, subtree: true });
    sync();
    const remember = (e: Event) => { const t = (e.target as Element)?.closest?.<HTMLElement>(CAN); if (t && !t.closest(POP)) back = t; };
    const key = (e: KeyboardEvent) => {
      if (!cur?.isConnected) return;
      if (e.key === "Escape") {
        if (cur.classList.contains("dlg")) return; // components/Dialog closes by itself
        cur.querySelector<HTMLElement>("[data-esc], .x")?.click();
      }
      if (e.key !== "Tab") return;
      const l = [...cur.querySelectorAll<HTMLElement>(CAN)].filter((x) => x.getClientRects().length);
      if (!l.length) { e.preventDefault(); return; }
      const a = document.activeElement as HTMLElement, at = l.indexOf(a);
      if (e.shiftKey ? at <= 0 : at === l.length - 1 || !cur.contains(a)) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
    };
    document.addEventListener("focusin", remember);
    document.addEventListener("pointerdown", remember);
    document.addEventListener("keydown", key);
    return () => { mo.disconnect(); document.removeEventListener("focusin", remember); document.removeEventListener("pointerdown", remember); document.removeEventListener("keydown", key); };
  }, []);
  return (
    <a className="skip" href="#content" onClick={(e) => {
      // past the header, which sits inside the page's content
      const bar = document.querySelector("#content .top");
      const to = (bar?.nextElementSibling || document.getElementById("content")) as HTMLElement | null;
      if (!to) return;
      e.preventDefault(); to.tabIndex = -1; to.focus(); to.scrollIntoView();
    }}>דילוג לתוכן</a>
  );
}

/** Footer link: stop the moving decorations, or let them move again. */
export function MotionLink() {
  const [still, setStill] = useState(false);
  useEffect(() => {
    setStill(isStill());
    // the accessibility toolbar's "stop flashing" is the same switch
    const sync = (e: Event) => setStill(!!(e as CustomEvent).detail);
    window.addEventListener("ys-still-sync", sync);
    return () => window.removeEventListener("ys-still-sync", sync);
  }, []);
  return <a href="#" role="button" onClick={(e) => {
    e.preventDefault();
    const v = !still; setStill(v);
    document.documentElement.classList.toggle("still", v);
    try { if (v) localStorage.setItem(STILL, "1"); else localStorage.removeItem(STILL); } catch {}
    window.dispatchEvent(new CustomEvent("ys-still", { detail: v }));
  }}>{still ? "הפעלת אנימציות" : "עצירת אנימציות"}</a>;
}
