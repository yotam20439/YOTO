"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function Beacon() {
  const path = usePathname();
  useEffect(() => {
    fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path }), keepalive: true }).catch(() => {});
  }, [path]);
  return null;
}
