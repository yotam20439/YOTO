"use client";
import { useEffect, useRef } from "react";
import { radioQuiet } from "@/lib/radio";

/** The radio's panel inside the site's admin: it fills the screen under the header and scrolls by itself. */
export default function RadioAdmin() {
  const f = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const el = f.current!;
    const size = () => { el.style.height = `${Math.max(420, innerHeight - el.getBoundingClientRect().top - scrollY)}px`; };
    // listening to a clip in the panel: the site's radio makes room
    const quiet = () => { try { el.contentDocument?.addEventListener("play", radioQuiet, true); } catch {} };
    size(); quiet();
    el.addEventListener("load", quiet);
    addEventListener("resize", size);
    const ro = new ResizeObserver(size); // the strip above the header may change
    ro.observe(document.body);
    return () => { el.removeEventListener("load", quiet); removeEventListener("resize", size); ro.disconnect(); };
  }, []);
  return <iframe ref={f} className="radioadmin" src="/api/admin/radio" title="ניהול הרדיו" />;
}
