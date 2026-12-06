"use client";
import { useState } from "react";
import Ico from "./Ico";

const WA = <Ico n="whatsapp" />;

/** Share a card: straight to WhatsApp (the app on a phone, WhatsApp Web on a computer), or copy the link. */
export default function WhatsAppShare({ id, title, small, copy = true }: { id: string; title: string; small?: boolean; copy?: boolean }) {
  const [copied, setCopied] = useState(false);
  const link = () => `${location.origin}/c/${id}?from=whatsapp`;
  const text = () => document.documentElement.lang === "en"
    ? `🎧 "${title}" – a ready-made Yoto card. Add it to your player in one tap:`
    : `🎧 "${title}" – כרטיס מוכן ל-Yoto. מוסיפים אותו לנגן בלחיצה:`;
  function wa() {
    const msg = encodeURIComponent(`${text()}\n${link()}`);
    const phone = /android|iphone|ipad/i.test(navigator.userAgent);
    window.open(phone ? `whatsapp://send?text=${msg}` : `https://wa.me/?text=${msg}`, phone ? "_self" : "_blank", "noopener");
    fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ path: location.pathname, type: "share_whatsapp", meta: { id } }), keepalive: true }).catch(() => {});
  }
  async function cp() {
    try { await navigator.clipboard.writeText(link().replace("from=whatsapp", "from=share")); setCopied(true); setTimeout(() => setCopied(false), 2200); } catch {}
  }
  return (
    <span className="washare">
      <button type="button" className={`wabtn${small ? " small" : ""}`} onClick={wa} title="שיתוף בוואטסאפ">{WA}{small ? "וואטסאפ" : "לשלוח בוואטסאפ"}</button>
      {copy && <button type="button" className={`share${small ? "" : " big"}`} onClick={cp} title="העתקת הקישור">{copied ? <><Ico n="check" />{"הועתק"}</> : <><Ico n="link" />{"קישור"}</>}</button>}
    </span>
  );
}
