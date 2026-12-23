"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Note } from "./Loader";
import { radioIsOn, radioQuiet, radioResume, radioStatus, radioToggle, useRadio } from "@/lib/radio";

/**
 * The small radio in the corner of every page: a press turns it on or off, and notes come out of it while it plays.
 * It sits in the root layout. The site's links load a whole new page, which would cut the sound, so while the radio
 * plays (and only then) they move between pages without a reload.
 */
export default function RadioPlayer({ tester }: { tester?: boolean }) {
  const r = useRadio(), path = usePathname(), router = useRouter();
  useEffect(() => {
    radioResume();
    const click = (e: MouseEvent) => {
      if (!radioIsOn() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement)?.closest?.("a") as HTMLAnchorElement | null;
      if (!a?.href || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
      let u: URL;
      try { u = new URL(a.href, location.href); } catch { return; }
      if (u.origin !== location.origin || u.pathname.startsWith("/api/") || /\.\w+$/.test(u.pathname)) return;
      if (u.pathname === location.pathname && u.search === location.search) return; // a #section of this page
      if (u.pathname.startsWith("/en/") !== location.pathname.startsWith("/en/")) return; // another language: the whole page changes
      e.preventDefault();
      (window as any).ys_soft = true; // "back" in the header may use the browser's history
      router.push(u.pathname + u.search + u.hash);
    };
    const other = () => radioQuiet(); // a player on the page started ("play" doesn't bubble, so it is caught on the way down)
    document.addEventListener("click", click);
    document.addEventListener("play", other, true);
    return () => { document.removeEventListener("click", click); document.removeEventListener("play", other, true); };
  }, [router]);
  // someone trying the radio: count the listening, and once there was enough of it, ask what they think
  const [askThem, setAsk] = useState(false);
  useEffect(() => {
    if (!tester || !r.on) return;
    const tell = (heard: string) => fetch("/api/radio", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ heard }) })
      .then((x) => (x.ok ? x.json() : null)).then((d) => d?.ask && setAsk(true)).catch(() => {});
    tell("start");
    const t = setInterval(() => tell("minute"), 60_000);
    return () => clearInterval(t);
  }, [tester, r.on]);
  const live = r.on || path === "/radio";
  useEffect(() => {
    if (!live) return;
    const tick = () => { if (document.visibilityState === "visible") radioStatus(); };
    tick();
    const t = setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", tick); };
  }, [live]);
  if (path === "/radio") return null; // the page has the big one, and the feedback form
  if (askThem) return (
    <aside key="ask" className="radiobox radioask" aria-label="מה דעתכם על הרדיו?">
      <p role="status"><b>איך הרדיו עד עכשיו?</b> נשמח לשמוע בכמה מילים.</p>
      <a className="btn primary small" href="/radio#feedback" onClick={() => setAsk(false)}>לספר לנו</a>
      <button className="btn ghost small" onClick={() => setAsk(false)}>לא עכשיו</button>
    </aside>
  );
  const label = r.on ? "השתקת הרדיו" : "הפעלת הרדיו";
  return (
    <aside className={`radiobox${r.on ? " on" : ""}${r.wait ? " wait" : ""}`} aria-label="רדיו לילדים">
      <button className="radiobtn" onClick={radioToggle} aria-label={label} title={label}>
        {r.on && !r.wait && <span aria-hidden="true"><span className="lnote n1"><Note color="#ff5c8a" /></span><span className="lnote n2"><Note color="#ffd23f" /></span><span className="lnote n3"><Note color="#4cc9f0" /></span></span>}
        <img src="/api/img/icon/radio" alt="" />
      </button>
      {(r.on || r.blocked) && <a className="radionow" href="/radio">{r.blocked ? <b>לחצו על הרדיו כדי להמשיך להקשיב</b> : r.wait ? <b>מתחברים…</b> : <><small>בשידור עכשיו</small><b>{r.now || "רדיו לילדים"}</b></>}</a>}
    </aside>
  );
}
