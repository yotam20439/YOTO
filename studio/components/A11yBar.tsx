"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { OPERATOR } from "@/lib/operator";

/**
 * The accessibility toolbar: a floating button on the right edge (can be hidden; the footer link brings it back)
 * that slides a panel out with display adjustments. The panel has its own plain look (system font, white, blue)
 * so it stays readable whatever the site looks like. Choices are kept in this browser (localStorage "ys_a11y";
 * "block flashing" shares "ys_still" with the footer's stop-animations link). Each choice is a class on <html>,
 * styled in globals.css under "Accessibility toolbar".
 */
type Opt = { id: string; he: string; en: string; icon: keyof typeof ICONS; group?: "contrast" };
const OPTS: Opt[] = [
  { id: "a11y-sr", he: "התאמה לקורא מסך", en: "Screen reader mode", icon: "sr" },
  { id: "a11y-kbd", he: "ניווט מקלדת", en: "Keyboard navigation", icon: "kbd" },
  { id: "still", he: "חסימת הבהובים", en: "Stop flashing", icon: "still" },
  { id: "a11y-font", he: "גופן קריא", en: "Readable font", icon: "font" },
  { id: "a11y-links", he: "הדגשת קישורים", en: "Highlight links", icon: "link" },
  { id: "a11y-light", he: "ניגודיות בהירה", en: "Light contrast", icon: "light", group: "contrast" },
  { id: "a11y-dark", he: "ניגודיות כהה", en: "Dark contrast", icon: "dark", group: "contrast" },
  { id: "a11y-gray", he: "גווני אפור", en: "Grayscale", icon: "gray" },
];
const ZOOMS = ["", "a11y-z1", "a11y-z2", "a11y-z3"];
const KEY = "ys_a11y", HIDE = "ys_a11y_hide", STILL = "ys_still";

const ICONS = {
  sr: <path d="M4 5h16v10H9l-5 4V5zM8 9h8M8 12h5" />,
  kbd: <path d="M3 7h18v10H3zM6 10h1M9 10h1M12 10h1M15 10h1M18 10h0M7 14h10" />,
  still: <path d="M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2M4 4l16 16" />,
  font: <path d="M5 19L11 5h2l6 14M8 13h8" />,
  link: <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />,
  light: <path d="M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5" />,
  dark: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
  gray: <path d="M12 3a9 9 0 1 0 0 18zM12 3a9 9 0 0 1 0 18" />,
  bigger: <path d="M4 18L9 6l5 12M6 14h6M17 8v6M14 11h6" />,
  smaller: <path d="M4 18L9 6l5 12M6 14h6M14 11h6" />,
  reset: <path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4" />,
  doc: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7" />,
  mail: <path d="M3 6h18v12H3zM3 7l9 6 9-6" />,
};
const Svg = ({ n }: { n: keyof typeof ICONS }) => (
  <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[n]}</svg>
);
/** The international accessibility symbol. */
const Person = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="currentColor">
    <circle cx="12" cy="4" r="2.2" />
    <path d="M4.5 7.6c-.5-.1-.9.3-.9.8 0 .4.3.7.7.8l4.7 1.1v3.4l-2.3 6.6c-.2.5.1 1 .6 1.2.5.2 1-.1 1.2-.6L11 15h2l2.5 5.9c.2.5.7.7 1.2.6.5-.2.8-.7.6-1.2l-2.3-6.6v-3.4L19.7 9.2c.4-.1.7-.4.7-.8 0-.5-.4-.9-.9-.8-2.5.5-5 .8-7.5.8s-5-.3-7.5-.8z" />
  </svg>
);

const read = (): string[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

export default function A11yBar() {
  const [on, setOn] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(true);
  const [en, setEn] = useState(false);
  const fab = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const t = (he: string, e: string) => (en ? e : he);

  useEffect(() => {
    setEn(document.documentElement.lang === "en");
    const list = read();
    try { if (localStorage.getItem(STILL) === "1" && !list.includes("still")) list.push("still"); } catch {}
    apply(list);
    try { setHidden(localStorage.getItem(HIDE) === "1"); } catch { setHidden(false); }
    const show = () => { setHidden(false); try { localStorage.removeItem(HIDE); } catch {} setOpen(true); };
    const still = (e: Event) => setOn((l) => { const v = (e as CustomEvent).detail ? [...new Set([...l, "still"])] : l.filter((x) => x !== "still"); save(v); return v; });
    window.addEventListener("ys-a11y", show);
    window.addEventListener("ys-still", still);
    return () => { window.removeEventListener("ys-a11y", show); window.removeEventListener("ys-still", still); };
  }, []);

  // the panel: focus goes in when it opens, Escape closes it, Tab stays inside
  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>(".a11yx")?.focus());
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); close(); return; }
      if (e.key !== "Tab" || !panel.current) return;
      const l = [...panel.current.querySelectorAll<HTMLElement>("button, a[href]")];
      const at = l.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  function save(list: string[]) {
    try { localStorage.setItem(KEY, JSON.stringify(list.filter((x) => x !== "still"))); if (list.includes("still")) localStorage.setItem(STILL, "1"); else localStorage.removeItem(STILL); } catch {}
  }
  function apply(list: string[]) {
    const h = document.documentElement;
    for (const o of OPTS) h.classList.toggle(o.id, list.includes(o.id));
    for (const z of ZOOMS) if (z) h.classList.toggle(z, list.includes(z));
    setOn(list);
  }
  function set(list: string[]) {
    apply(list); save(list);
    window.dispatchEvent(new CustomEvent("ys-still-sync", { detail: list.includes("still") }));
  }
  function toggle(o: Opt) {
    let l = on.includes(o.id) ? on.filter((x) => x !== o.id) : [...on, o.id];
    if (o.group && l.includes(o.id)) l = l.filter((x) => x === o.id || OPTS.find((p) => p.id === x)?.group !== o.group);
    set(l);
  }
  const zoom = Math.max(0, ZOOMS.findIndex((z) => z && on.includes(z)));
  function setZoom(n: number) { set([...on.filter((x) => !ZOOMS.includes(x)), ...(n > 0 ? [ZOOMS[n]] : [])]); }
  function close() { setOpen(false); requestAnimationFrame(() => fab.current?.focus()); }
  function hideFab() { setHidden(true); try { localStorage.setItem(HIDE, "1"); } catch {} }

  // the admin's own screens don't carry the floating button (the admin asked, 23 Dec 2026); the footer link still opens the toolbar
  const adminPage = (usePathname() || "").startsWith("/admin");
  const mail = `mailto:${OPERATOR.email}?subject=${encodeURIComponent(t("משוב נגישות – Myostudio", "Accessibility feedback – Myostudio"))}`;
  return (
    <div className="a11yroot" translate="no" lang={en ? "en" : "he"} dir={en ? "ltr" : "rtl"}>
      {!hidden && !adminPage && (
        <div className={`a11yfab${open ? " away" : ""}`}>
          <button ref={fab} type="button" className="a11yopen" aria-expanded={open} aria-controls="a11ypanel" onClick={() => setOpen(true)}
            aria-label={t("פתיחת סרגל הנגישות", "Open the accessibility toolbar")} title={t("נגישות", "Accessibility")}><Person /></button>
          <button type="button" className="a11yhide" onClick={hideFab} aria-label={t("הסתרת כפתור הנגישות (אפשר להחזיר אותו בקישור בתחתית העמוד)", "Hide the accessibility button (the link at the foot of the page brings it back)")}
            title={t("הסתרת הכפתור", "Hide the button")}>×</button>
        </div>
      )}
      {open && <div className="a11yshade" onClick={close} aria-hidden="true" />}
      <div id="a11ypanel" ref={panel} className={`a11ypanel${open ? " open" : ""}`} role="dialog" aria-modal="true" aria-labelledby="a11yttl" inert={!open}>
        <div className="a11yhead">
          <h2 id="a11yttl">{t("סרגל נגישות", "Accessibility toolbar")}</h2>
          <button type="button" className="a11yx" onClick={close} aria-label={t("סגירת סרגל הנגישות", "Close the accessibility toolbar")}>×</button>
        </div>
        <div className="a11ygrid">
          {OPTS.map((o) => (
            <button key={o.id} type="button" className="a11yopt" aria-pressed={on.includes(o.id)} onClick={() => toggle(o)}>
              <Svg n={o.icon} /><span>{t(o.he, o.en)}</span>
            </button>
          ))}
        </div>
        <div className="a11yzoom" role="group" aria-label={t("גודל טקסט", "Text size")}>
          <button type="button" className="a11yopt" onClick={() => setZoom(zoom - 1)} disabled={zoom === 0} aria-label={t("הקטנת טקסט", "Smaller text")}><Svg n="smaller" /><span>{t("הקטנת טקסט", "Smaller text")}</span></button>
          <span className="a11yzval" aria-live="polite">{`${[100, 115, 130, 150][zoom]}%`}</span>
          <button type="button" className="a11yopt" onClick={() => setZoom(zoom + 1)} disabled={zoom === ZOOMS.length - 1} aria-label={t("הגדלת טקסט", "Bigger text")}><Svg n="bigger" /><span>{t("הגדלת טקסט", "Bigger text")}</span></button>
        </div>
        <hr />
        <div className="a11yfoot">
          <button type="button" className="a11ylink" onClick={() => set([])}><Svg n="reset" /><span>{t("ביטול נגישות", "Reset all")}</span></button>
          <a className="a11ylink" href="/accessibility"><Svg n="doc" /><span>{t("הצהרת נגישות", "Accessibility statement")}</span></a>
          <a className="a11ylink" href={mail}><Svg n="mail" /><span>{t("שליחת משוב", "Send feedback")}</span></a>
        </div>
      </div>
    </div>
  );
}

/** Footer link: opens the toolbar (and brings its button back if it was hidden). */
export function A11yBarLink() {
  return <a href="#" role="button" onClick={(e) => { e.preventDefault(); window.dispatchEvent(new Event("ys-a11y")); }}>סרגל נגישות</a>;
}
