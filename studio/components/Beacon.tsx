"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Page views, plus where the visit came from (on the first page of a visit only). */
export default function Beacon() {
  const path = usePathname();
  useEffect(() => {
    let ref = "", from = "";
    try {
      if (!sessionStorage.getItem("ys_seen")) {
        sessionStorage.setItem("ys_seen", "1");
        const r = document.referrer;
        if (r && !r.startsWith(location.origin)) ref = r;
        const p = new URLSearchParams(location.search);
        from = p.get("from") || p.get("utm_source") || p.get("ref") || "";
      }
    } catch {}
    const send = (extra: any) => fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, lang: document.documentElement.lang, ...extra }), keepalive: true }).catch(() => {});
    send({ ref, from });
    // "still here": when the tab comes back to the front, and every 3 hours while it stays there (kept rare to save
    // server usage); "left": once when the tab is hidden or closed, so the visit's length is known without pinging
    const ping = () => { if (document.visibilityState === "visible") send({ ping: 1 }); };
    const leave = () => { try { navigator.sendBeacon("/api/t", new Blob([JSON.stringify({ path, ping: 1, leave: 1 })], { type: "application/json" })); } catch {} };
    const vis = () => (document.visibilityState === "visible" ? ping() : leave());
    const t = setInterval(ping, 3 * 60 * 60_000);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("pagehide", leave);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); window.removeEventListener("pagehide", leave); };
  }, [path]);
  return null;
}
