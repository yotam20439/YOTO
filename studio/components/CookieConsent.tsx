"use client";
import { useEffect, useState } from "react";

/** The cookie choice: "all" (statistics too) or "necessary" (only what the site needs to work). Kept a year. */
export const CONSENT = "ys_consent";
const read = () => { try { return document.cookie.match(/(?:^|;\s*)ys_consent=([^;]+)/)?.[1] || ""; } catch { return ""; } };

/** Bottom banner until a choice is made; the footer's "הגדרות עוגיות" opens it again. */
export default function CookieConsent() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!read()) setShow(true);
    const open = () => setShow(true);
    window.addEventListener("ys-cookies", open);
    return () => window.removeEventListener("ys-cookies", open);
  }, []);
  const choose = (v: "all" | "necessary") => {
    const secure = location.protocol === "https:" ? "; secure" : "";
    document.cookie = `${CONSENT}=${v}; path=/; max-age=31536000; samesite=lax${secure}`;
    setShow(false);
    // with "all", count this page now (the statistics id is made on this request); with "necessary" the server drops the id
    fetch("/api/t", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v === "all" ? { path: location.pathname, lang: document.documentElement.lang } : { path: location.pathname, ping: 1, leave: 1 }), keepalive: true }).catch(() => {});
  };
  if (!show) return null;
  return (
    <div className="cookiebar" role="dialog" aria-label="עוגיות">
      <p><b>🍪 עוגיות</b> האתר משתמש בעוגיות שהכרחיות כדי שיעבוד (למשל כדי שתישארו מחוברים), ובהסכמתכם גם במזהה אקראי לסטטיסטיקה, כדי לדעת איך משתמשים באתר ולשפר אותו. אין עוגיות של פרסום או של צד שלישי. <a href="/privacy">מדיניות פרטיות</a></p>
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <button className="btn primary small" onClick={() => choose("all")}>מסכים/ה להכל</button>
        <button className="btn ghost small" onClick={() => choose("necessary")}>רק הכרחיות</button>
      </div>
    </div>
  );
}

/** Footer link that reopens the choice. */
export function CookieSettingsLink() {
  return <a href="#" role="button" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new Event("ys-cookies")); }}>הגדרות עוגיות</a>;
}
