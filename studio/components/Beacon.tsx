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
    // while the tab is open and in front: "still here" once a minute, for the live count
    const ping = () => { if (document.visibilityState === "visible") send({ ping: 1 }); };
    const t = setInterval(ping, 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", ping); };
  }, [path]);
  return null;
}
