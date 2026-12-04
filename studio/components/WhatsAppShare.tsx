"use client";
import { useState } from "react";
import Ico from "./Ico";

const WA = <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true" style={{ verticalAlign: "-3px" }}><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8S23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4c-1.2-1.8-1.8-3.8-1.8-6 0-5.9 4.9-10.7 11-10.7s11 4.8 11 10.7-4.9 10.9-11 10.9zm6-8c-.3-.2-1.9-1-2.2-1.1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.4-.5-2.6-1.6-1-.9-1.6-1.9-1.8-2.2-.2-.3 0-.5.1-.7l.5-.6c.2-.2.2-.4.3-.6.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.7s1.2 3.2 1.4 3.4c.2.2 2.4 3.6 5.8 5 2.9 1.1 3.4.9 4 .8.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"/></svg>;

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
      <button type="button" className={`wabtn${small ? " small" : ""}`} onClick={wa} title="שיתוף בוואטסאפ">{WA} {small ? "וואטסאפ" : "לשלוח בוואטסאפ"}</button>
      {copy && <button type="button" className={`share${small ? "" : " big"}`} onClick={cp} title="העתקת הקישור">{copied ? <><Ico n="check" />{"הועתק"}</> : <><Ico n="link" />{"קישור"}</>}</button>}
    </span>
  );
}
