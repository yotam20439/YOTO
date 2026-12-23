"use client";
import { useEffect, useState } from "react";
import Ico, { IcoText } from "./Ico";
import { tell } from "./Dialog";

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
  if (isIOS()) return "ההתראות חסומות. באייפון: הגדרות ← התראות ← Myostudio ← לאפשר. אם האפליקציה נשמרה לפני שהכתובת התחלפה, מוחקים אותה ממסך הבית ושומרים מחדש מ-" + location.host + ".";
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
      {st !== "blocked" && <button className="btn primary sm" disabled={st === "busy"} onClick={async () => { setSt("busy"); setSt(await turnOn()); }}>{st === "busy" ? <span className="spin" role="img" aria-label="טוען" /> : "להפעיל"}</button>}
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
  if (st === "blocked") return <button className="menuitem" onClick={() => tell(blockedHelp())}><Ico n="bell" />ההתראות חסומות</button>;
  return <button className="menuitem" disabled={st === "busy"} onClick={async () => { setSt("busy"); const r = await turnOn(); setSt(r === "on" ? "on" : r === "blocked" ? "blocked" : "show"); }}><Ico n="bell" />{st === "busy" ? "מפעילים…" : "הפעלת התראות"}</button>;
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
  return <button type="button" className={`btn ghost notify ${compact ? "sm" : ""}`} onClick={on} disabled={st === "busy"}>{st === "busy" ? <span className="spin" role="img" aria-label="טוען" /> : <IcoText t={label} />}</button>;
}

/** 📲 Install as an app: a tap on the banner opens the browser's own install prompt where there is one (Android, desktop Chrome).
 *  Safari on iPhone lets no page do that, so there a tap shows where to press, with an arrow pointing at the share button. */
export function InstallBanner() {
  const [evt, setEvt] = useState<any>(null);
  const [ios, setIos] = useState<false | "safari" | "other">(false);
  const [hide, setHide] = useState(true);
  const [guide, setGuide] = useState(false);
  // Safari's bar follows the phone's language: in Hebrew (and other right-to-left languages) its buttons sit mirrored, on the left
  const [side, setSide] = useState<"left" | "right">("right");
  useEffect(() => {
    if (standalone()) return;
    try { if (localStorage.getItem("ys_install_hide")) return; } catch {}
    setHide(false);
    if (isIOS()) setIos(/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent) ? "other" : "safari");
    setSide(/^(he|iw|ar|fa|ur)\b/i.test(navigator.language || "") ? "left" : "right");
    const h = (e: any) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  const close = () => { setHide(true); try { localStorage.setItem("ys_install_hide", "1"); } catch {} };
  async function go() {
    if (evt) { evt.prompt(); const r = await evt.userChoice.catch(() => null); setEvt(null); if (r?.outcome === "accepted") close(); return; }
    if (ios) setGuide(true);
  }
  if (hide || (!evt && !ios)) return null;
  return (
    <>
      <div className="install" role="button" tabIndex={0} onClick={go} onKeyDown={(e) => e.key === "Enter" && go()} style={{ cursor: "pointer" }}>
        <img src="/icon-192.png" alt="סמל האפליקציה Myostudio" />
        <div>
          <b><Ico n="phone" />Myostudio כאפליקציה</b>
          <span className="small muted">{ios ? "לחצו כאן ונראה לכם איך מוסיפים למסך הבית. ככה גם מקבלים התראות." : "לחצו כאן להתקנה: אייקון במסך הבית, נפתח במסך מלא, וגם התראות כשהכרטיס מוכן."}</span>
        </div>
        <span className="btn primary sm">{ios ? "איך?" : "להתקין"}</span>
        <button className="x" onClick={(e) => { e.stopPropagation(); close(); }} aria-label="סגירה"><Ico n="x" /></button>
      </div>
      {guide && (
        <div className={`a2hs ${ios} ${side}`} onClick={() => setGuide(false)} role="dialog" aria-modal="true" aria-label="הוספה למסך הבית">
          <div className="a2hsbox">
            <img src="/icon-192.png" alt="סמל האפליקציה Myostudio" />
            <ol>
              <li>לוחצים על כפתור השיתוף <b><Ico n="up" /></b> {ios === "safari" ? (side === "left" ? "בפס שלמטה, בצד שמאל (ואם לא רואים אותו: על ··· ואז \"שיתוף\")" : "בפס שלמטה, בצד ימין (ואם לא רואים אותו: על ··· ואז \"שיתוף\")") : "למעלה, ליד הכתובת"}</li>
              <li>גוללים ובוחרים <b>"הוספה למסך הבית"</b></li>
              <li>לוחצים <b>"הוסף"</b>, וזהו</li>
            </ol>
            <p className="small muted">אחר כך פותחים את Myostudio מהאייקון במסך הבית.</p>
            <button className="btn ghost sm" data-esc>הבנתי</button>
          </div>
          <div className="a2hsarrow" aria-hidden="true"><Ico n="up" size={56} /></div>
        </div>
      )}
    </>
  );
}

/** An app installed from the old address: on iPhone its notifications can't work, so suggest adding it again from the new one. */
export function OldAppNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      const sp = new URLSearchParams(location.search);
      if (sp.get("oldapp") === "1") {
        sp.delete("oldapp");
        history.replaceState(null, "", location.pathname + (sp.toString() ? "?" + sp : "") + location.hash);
        if (standalone()) localStorage.setItem("ys_oldapp", "1");
      }
      if (isIOS() && localStorage.getItem("ys_oldapp") === "1" && !localStorage.getItem("ys_oldapp_hide")) setShow(true);
    } catch {}
  }, []);
  if (!show) return null;
  return (
    <div className="note">
      <b><Ico n="phone" />האפליקציה שלכם הותקנה מהכתובת הישנה של האתר</b>
      <p className="small" style={{ margin: "4px 0 8px" }}>הכול עובד, אבל באייפון התראות לא יגיעו אליה. כדי לקבל התראות: מוחקים את האייקון ממסך הבית, פותחים בספארי את <b dir="ltr">{location.host}</b> ומוסיפים שוב למסך הבית.</p>
      <button className="btn ghost small" onClick={() => { try { localStorage.setItem("ys_oldapp_hide", "1"); } catch {} setShow(false); }}>הבנתי</button>
    </div>
  );
}
