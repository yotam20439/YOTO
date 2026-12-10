"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Loader from "./Loader";

/**
 * Between pages: the moment a link inside the site is pressed, the current page dims and blurs with the loading
 * radio on top, until the next page is there. No separate loading page: the page you were on stays underneath.
 */
export default function NavLoader() {
  const [on, setOn] = useState(false);
  const path = usePathname();
  useEffect(() => { setOn(false); }, [path]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    let w: ReturnType<typeof setInterval> | null = null;
    const stop = () => { if (t) clearTimeout(t); if (w) clearInterval(w); t = null; w = null; setOn(false); };
    const click = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement | null;
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      let u: URL;
      try { u = new URL(a.href, location.href); } catch { return; }
      if (u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // the same page (or a #section of it)
      if (t) clearTimeout(t);
      if (w) clearInterval(w);
      setOn(true);
      // the new page is in once the address changes (also when only ?query changes, which the path doesn't show)
      const from = location.href, at = Date.now();
      w = setInterval(() => {
        // a safety net: if the navigation never happens (cancelled, offline), don't leave the screen dimmed
        if (location.href !== from || Date.now() - at > 15000) stop();
      }, 80);
    };
    // capture: seen first, even when a card stops the click from bubbling (the update cards do)
    document.addEventListener("click", click, true);
    window.addEventListener("pageshow", stop);
    window.addEventListener("popstate", stop);
    return () => { document.removeEventListener("click", click, true); window.removeEventListener("pageshow", stop); window.removeEventListener("popstate", stop); stop(); };
  }, []);
  if (!on) return null;
  return <div className="navload"><Loader /></div>;
}
