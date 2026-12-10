"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Loader from "./Loader";

/**
 * Between pages: if the next page takes a moment, the loading radio shows over the current one,
 * so a slow page doesn't look like the site got stuck. Only for links within the site, after a short pause.
 */
export default function NavLoader() {
  const [on, setOn] = useState(false);
  const path = usePathname();
  useEffect(() => { setOn(false); }, [path]);
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const stop = () => { if (t) clearTimeout(t); t = null; setOn(false); };
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement | null;
      if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return;
      let u: URL;
      try { u = new URL(a.href, location.href); } catch { return; }
      if (u.origin !== location.origin || u.pathname.startsWith("/api/")) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // the same page (or a #section of it)
      if (t) clearTimeout(t);
      t = setTimeout(() => setOn(true), 350);
    };
    document.addEventListener("click", click);
    window.addEventListener("pageshow", stop);
    window.addEventListener("popstate", stop);
    return () => { document.removeEventListener("click", click); window.removeEventListener("pageshow", stop); window.removeEventListener("popstate", stop); stop(); };
  }, []);
  if (!on) return null;
  return <div className="navload"><Loader /></div>;
}
