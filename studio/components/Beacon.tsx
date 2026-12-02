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
    fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path, ref, from }), keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}
