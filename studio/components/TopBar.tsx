"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Avatar from "./Avatar";
import { switchLang } from "./LangSwitch";
import Stars from "./Stars";
import Ico, { IcoText } from "./Ico";
import { NotifyMenuItem } from "./AppBits";

/** The "who I am and why I built it" page: its link shows once the page is published. */
const ABOUT = true;
type Lvl = { name: string; icon: string; pct: number; next: { name: string; left: number } | null; stars?: number };
export default function TopBar({ name, seed, admin, level, support }: { name?: string; seed?: string; admin?: boolean; level?: Lvl | null; support?: boolean }) {
  const [open, setOpen] = useState(false);
  const [shut, setShut] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  // closing plays a short shrink back into the button before the menu goes away
  const close = (focusBack = false) => {
    setShut(true);
    setTimeout(() => { setOpen(false); setShut(false); if (focusBack) btn.current?.focus(); }, 140);
  };
  useEffect(() => {
    if (!open) return;
    // focus goes into the menu, arrows move between its items
    requestAnimationFrame(() => (box.current?.querySelector(".menu .menuitem") as HTMLElement | null)?.focus({ preventScroll: true }));
    const out = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) close(); };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") { close(true); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const items = Array.from(box.current?.querySelectorAll<HTMLElement>(".menu .menuitem") || []);
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
    };
    document.addEventListener("mousedown", out); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", out); document.removeEventListener("keydown", esc); };
  }, [open]);
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    location.href = "/";
  }
  const here = usePathname() || "";
  const [lang, setLang] = useState("he");
  useEffect(() => { setLang(document.documentElement.lang === "en" ? "en" : "he"); }, []);
  const other = lang === "en" ? "he" : "en";
  // back: to the previous page on this site, or else to "my cards"
  const showBack = !!name && here !== "/home" && here !== "/";
  function goBack() {
    let same = false;
    try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch {}
    if ((same || (window as any).ys_soft) && history.length > 1) history.back(); else location.href = "/home";
  }
  const item = (href: string, label: string) => <a className={`menuitem${here === href ? " on" : ""}`} href={href}><IcoText t={label} /></a>;
  return (
    <div className="top">
      <div className="topstart">
      {showBack && <button className="backbtn" onClick={goBack} aria-label="חזרה" title="חזרה"><span className="arr" aria-hidden="true">→</span><span className="bt">חזרה</span></button>}
      <a className="logo" href={name ? "/home" : "/"}><span className="dot"><img src="/api/img/icon/radio" alt="" /></span> <span className="wordmark">Myo<b>studio</b></span></a>
      </div>
      {!name && (
        <nav className="topnav" aria-label="ניווט">
          <a className={here === "/library" ? "on" : ""} href="/library"><Ico n="books" />ספרייה</a>
          <a className={here.startsWith("/guide") ? "on" : ""} href="/guide/podcast-to-yoto"><Ico n="book" />מדריך</a>
          {ABOUT && <a className={here === "/about" ? "on" : ""} href="/about"><Ico n="user" />מי אני</a>}
          <a className="navlogin" href="/#auth">כניסה</a>
        </nav>
      )}
      {!name && <button className="langbtn" translate="no" onClick={() => switchLang(other)} lang={other} aria-label={other === "en" ? "EN – English" : "עב – עברית"}>{other === "en" ? "EN" : "עב"}</button>}
      {name && (
        <div className="usermenu" ref={box}>
          <button ref={btn} className="userbtn" onClick={() => (open ? close() : setOpen(true))} aria-expanded={open} title="התפריט שלי">
            <span className="avwrap"><Avatar seed={seed || name} />{level?.stars ? <span className="avstars"><Stars n={level.stars} size={11} /></span> : null}</span>
            <span className="uname" translate="no">{name}</span>
            <span className="caret" aria-hidden="true">▾</span>
          </button>
          {open && (
            <div className={`menu${shut ? " shut" : ""}`}>
              <div className="menuhead"><span className="avwrap"><Avatar seed={seed || name} size={44} />{level?.stars ? <span className="avstars big"><Stars n={level.stars} size={15} /></span> : null}</span><b translate="no">{name}</b></div>
              {level && <a className="menulevel" href="/account#level" title={level.next ? `עוד ${level.next.left} ל${level.next.name}` : "הדרגה הגבוהה ביותר"}>
                <Ico n={level.icon} size={30} /><span><b>{level.name}</b><i className="lvbar"><i style={{ width: `${level.pct}%` }} /></i></span>
              </a>}
              {/* making cards first, then help and about the site, then the person's own settings; admin and sign-out last */}
              {item("/home", "🏠 בית")}
              {item("/new", "➕ כרטיס חדש")}
              {item("/home#mycards", "🧰 הכרטיסים שלי")}
              {item("/library", "📚 ספרייה")}
              <hr className="menusep" />
              {item("/guide/podcast-to-yoto", "📖 מדריך")}
              {ABOUT && item("/about", "🙋 מי אני")}
              {support && <a className="menuitem" href="/support"><Ico n="heart" />תמיכה באתר</a>}
              <hr className="menusep" />
              {item("/account", "👤 החשבון שלי")}
              <NotifyMenuItem />
              <button className="menuitem" translate="no" onClick={() => switchLang(other)}><Ico n="globe" />{other === "en" ? "English" : "עברית"}</button>
              <hr className="menusep" />
              {admin && item("/admin", "🔒 אדמין")}
              <button className="menuitem" onClick={logout}><Ico n="door" />יציאה</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
