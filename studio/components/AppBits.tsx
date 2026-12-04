"use client";
import { useEffect, useState } from "react";
import Ico, { IcoText } from "./Ico";

const isIOS = () => typeof navigator !== "undefined" && /iphone|ipad|ipod/i.test(navigator.userAgent);
const standalone = () => typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone === true);
const pushable = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** Registers the service worker once per page load (notifications, install as an app). */
export function SW() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}

function b64ToBytes(s: string) {
  const pad = "=".repeat((4 - (s.length % 4)) % 4);
  const raw = atob((s + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/** Where to unblock notifications, in words for this device. */
function blockedHelp() {
  if (isIOS()) return "ההתראות חסומות. באייפון: הגדרות ← התראות ← Yoto Studio ← לאפשר. אם האפליקציה נשמרה לפני שהכתובת התחלפה, מוחקים אותה ממסך הבית ושומרים מחדש מ-stud-yo.vercel.app.";
  if (/android/i.test(navigator.userAgent)) return "ההתראות חסומות. באנדרואיד: לוחצים על המנעול ליד הכתובת (או בהגדרות האפליקציה) ← הרשאות ← התראות ← לאפשר.";
  return "ההתראות חסומות בדפדפן. לוחצים על המנעול ליד הכתובת ← התראות ← לאפשר, ומרעננים.";
}

/** Asks the browser for permission (must run from a tap) and saves this device's subscription. */
async function turnOn(): Promise<"on" | "off" | "blocked" | "dismissed"> {
  try {
    // the permission prompt first, while we're still inside the tap (Safari ignores it after other awaits)
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm === "denied") return "blocked";
    if (perm !== "granted") return "dismissed";
    const { key } = await fetch("/api/push").then((r) => r.json());
    const reg = (await navigator.serviceWorker.getRegistration()) || (await navigator.serviceWorker.register("/sw.js"));
    await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
    const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sub: sub.toJSON() }) });
    return r.ok ? "on" : "off";
  } catch { return "off"; }
}

/**
 * 🔔 A friendly ask, once: only where notifications can work and the browser hasn't asked yet.
 * "Not now" hides it for two weeks. On iPhone it shows only inside the app saved to the Home Screen.
 */
export function NotifyPrompt() {
  const [show, setShow] = useState(false);
  const [st, setSt] = useState<"" | "busy" | "on" | "blocked" | "dismissed" | "off">("");
  useEffect(() => {
    (async () => {
      if (!pushable() || Notification.permission === "denied") return;
      try { if (Number(localStorage.getItem("ys_notify_later") || 0) > Date.now()) return; } catch {}
      const d = await fetch("/api/push").then((r) => r.json()).catch(() => ({}));
      if (d.key && !d.on) setShow(true);
    })();
  }, []);
  const later = () => { setShow(false); try { localStorage.setItem("ys_notify_later", String(Date.now() + 14 * 24 * 3600_000)); } catch {} };
  if (!show) return null;
  if (st === "on") return <div className="install notifyask"><span className="big"><Ico n="bell" /></span><div><b>מעולה, ההתראות פועלות!</b><span className="small muted">נעדכן כשיש כרטיסים חדשים בספרייה וכשכרטיס שלכם מוכן.</span></div></div>;
  return (
    <div className="install notifyask">
      <span className="big"><Ico n="bell" /></span>
      <div>
        <b>רוצים לדעת כשיש כרטיסים חדשים?</b>
        <span className="small muted">{st === "blocked" ? blockedHelp() : st === "dismissed" ? "לא אושר. לוחצים שוב על \"להפעיל\" ובוחרים \"אפשר\"." : st === "off" ? "משהו נכשל בהפעלה. אפשר לנסות שוב." : "התראה קצרה כשנוספים כרטיסים לספרייה וכשכרטיס שלכם מוכן. לכל היותר פעם ביום, ואפשר לכבות בכל רגע."}</span>
      </div>
      {st !== "blocked" && <button className="btn primary sm" disabled={st === "busy"} onClick={async () => { setSt("busy"); setSt(await turnOn()); }}>{st === "busy" ? <span className="spin" /> : "להפעיל"}</button>}
      <button className="x" onClick={later} aria-label="לא עכשיו" title="לא עכשיו"><Ico n="x" /></button>
    </div>
  );
}

/** In the user menu: "turn on notifications", only while this device doesn't get them yet. */
export function NotifyMenuItem() {
  const [st, setSt] = useState<"" | "show" | "busy" | "on" | "blocked">("");
  useEffect(() => {
    (async () => {
      if (!pushable()) return;
      if (Notification.permission === "denied") return setSt("blocked");
      const d = await fetch("/api/push").then((r) => r.json()).catch(() => ({}));
      if (!d.key) return;
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (!(sub && d.on)) setSt("show");
    })();
  }, []);
  if (!st || st === "on") return null;
  if (st === "blocked") return <button className="menuitem" role="menuitem" onClick={() => alert(blockedHelp())}><Ico n="bell" />ההתראות חסומות</button>;
  return <button className="menuitem" role="menuitem" disabled={st === "busy"} onClick={async () => { setSt("busy"); const r = await turnOn(); setSt(r === "on" ? "on" : r === "blocked" ? "blocked" : "show"); }}><Ico n="bell" />{st === "busy" ? "מפעילים…" : "הפעלת התראות"}</button>;
}

/** 🔔 "Tell me when it's ready": turns on notifications for this device. */
export function NotifyButton({ label = "🔔 תודיעו לי כשהכרטיס מוכן", compact = false }: { label?: string; compact?: boolean }) {
  const [st, setSt] = useState<"loading" | "off" | "on" | "busy" | "blocked" | "ios" | "none">("loading");
  useEffect(() => {
    (async () => {
      if (!pushable()) return setSt(isIOS() && !standalone() ? "ios" : "none");
      if (Notification.permission === "denied") return setSt("blocked");
      const d = await fetch("/api/push").then((r) => r.json()).catch(() => ({}));
      if (!d.key) return setSt("none");
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setSt(sub && d.on ? "on" : "off");
    })();
  }, []);
  async function on() {
    setSt("busy");
    const r = await turnOn();
    setSt(r === "dismissed" ? "off" : r);
  }
  if (st === "loading" || st === "none") return null;
  if (st === "on") return compact ? null : <p className="small muted notify"><Ico n="bell" />ההתראות פועלות במכשיר הזה.</p>;
  if (st === "blocked") return compact ? null : <p className="small muted notify"><Ico n="bell_off" />{blockedHelp()}</p>;
  if (st === "ios") return compact ? null : <p className="small muted notify"><Ico n="bell" />באייפון אפשר לקבל התראות אחרי שמוסיפים את האתר למסך הבית (שיתוף ← "הוספה למסך הבית").</p>;
  return <button type="button" className={`btn ghost notify ${compact ? "sm" : ""}`} onClick={on} disabled={st === "busy"}>{st === "busy" ? <span className="spin" /> : <IcoText t={label} />}</button>;
}

/** 📲 Install as an app: the browser's own prompt where there is one, a short how-to on iPhone. */
export function InstallBanner() {
  const [evt, setEvt] = useState<any>(null);
  const [ios, setIos] = useState(false);
  const [hide, setHide] = useState(true);
  useEffect(() => {
    if (standalone()) return;
    try { if (localStorage.getItem("ys_install_hide")) return; } catch {}
    setHide(false);
    setIos(isIOS());
    const h = (e: any) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  const close = () => { setHide(true); try { localStorage.setItem("ys_install_hide", "1"); } catch {} };
  if (hide || (!evt && !ios)) return null;
  return (
    <div className="install">
      <img src="/icon-192.png" alt="" />
      <div>
        <b><Ico n="phone" />Yoto Studio כאפליקציה</b>
        <span className="small muted">{ios ? <>בספארי: לוחצים על כפתור השיתוף <b><Ico n="up" /></b> ← <b>"הוספה למסך הבית"</b>. ככה גם מקבלים התראות.</> : "אייקון במסך הבית, נפתח במסך מלא, וגם התראות כשהכרטיס מוכן."}</span>
      </div>
      {evt && <button className="btn primary sm" onClick={async () => { evt.prompt(); await evt.userChoice.catch(() => null); setEvt(null); close(); }}>להתקין</button>}
      <button className="x" onClick={close} aria-label="סגירה"><Ico n="x" /></button>
    </div>
  );
}
