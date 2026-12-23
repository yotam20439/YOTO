"use client";
import { useEffect, useRef, useState } from "react";
import Ico from "./Ico";

export type CoverChoice = { theme?: string | null; photo?: string | null };
type Theme = { id: string; name: string; swatch: string };
let themesCache: Theme[] | null = null;

/** Shrinks a chosen photo in the browser to the cover size (638x1011, cropped to fill) as JPEG base64. */
async function toCoverJpeg(file: File): Promise<string> {
  const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
  const W = 638, H = 1011, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const s = Math.max(W / img.width, H / img.height), w = img.width * s, h = img.height * s;
  c.getContext("2d")!.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  return c.toDataURL("image/jpeg", 0.82).split(",")[1];
}

export default function CoverPicker({ title, icons, titles, value, onChange, hasSavedPhoto, batch, slot, exactSrc, artSource, artCard }: {
  title: string; icons: string[]; titles: string[]; value: CoverChoice; onChange: (v: CoverChoice) => void; hasSavedPhoto?: boolean;
  artSource?: string; // a new card's tracks come from a podcast that has its own picture: offer it as a cover
  artCard?: string; // a card that already has the podcast-picture cover: keep offering it while editing
  exactSrc?: string; // the saved cover is a finished picture (from Yoto or the library): shown as it is while it's kept
  batch?: string[]; slot?: number; // other cards created together, so "automatic" gives each its own background
}) {
  const [autoName, setAutoName] = useState("");
  const [themes, setThemes] = useState<Theme[]>(themesCache || []);
  const [src, setSrc] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!themesCache) fetch("/api/themes").then((r) => r.json()).then((d) => { themesCache = d.themes; setThemes(d.themes); }).catch(() => {}); }, []);
  const key = JSON.stringify([title, icons.slice(0, 9), value.theme, value.photo?.length, hasSavedPhoto, batch, slot, artSource, artCard]);
  const hasArt = !!(artSource || artCard);
  const keepExact = !!exactSrc && !!hasSavedPhoto && value.photo === undefined;
  useEffect(() => {
    if (keepExact) return;
    setBusy(true);
    const ctl = new AbortController();
    const t = setTimeout(() => {
      fetch("/api/cover/preview", { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, icons, titles: titles.slice(0, 20), theme: value.theme, photo: value.photo, batch, slot, artSource, artCard }) })
        .then((r) => { setAutoName(decodeURIComponent(r.headers.get("X-Theme-Name") || "")); return r.ok ? r.blob() : null; }).then((b) => { if (b) setSrc((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(b); }); setBusy(false); })
        .catch(() => {});
    }, 450);
    return () => { clearTimeout(t); ctl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const usingPhoto = !!value.photo || (hasSavedPhoto && value.photo !== null);
  return (
    <div className="coverpick">
      <div className="cpreview">{keepExact ? <img src={exactSrc} alt="הכריכה של הכרטיס" /> : src ? <img src={src} alt="תצוגה מקדימה של הכריכה" style={{ opacity: busy ? 0.6 : 1 }} /> : <span className="spin" role="img" aria-label="טוען" />}</div>
      <div className="cthemes">
        <button aria-pressed={!value.theme && !usingPhoto} className={`sw auto${!value.theme && !usingPhoto ? " on" : ""}`} onClick={() => onChange({ theme: null, photo: usingPhoto ? null : value.photo })} title="מתאים לתוכן, ושונה מהכרטיסים האחרים שלכם"><Ico n="sparkle" /><span>{!value.theme && !usingPhoto && autoName ? `אוטומטי: ${autoName}` : "אוטומטי"}</span></button>
        {hasArt && (
          <button aria-pressed={value.theme === "podcast" && !usingPhoto} className={`sw${value.theme === "podcast" && !usingPhoto ? " on" : ""}`} onClick={() => onChange({ theme: "podcast", photo: usingPhoto ? null : value.photo })} title="התמונה של הפודקאסט עצמו">
            <Ico n="headphones" /><span>תמונת הפודקאסט</span>
          </button>
        )}
        {themes.map((t) => (
          <button key={t.id} aria-pressed={value.theme === t.id && !usingPhoto} className={`sw${value.theme === t.id && !usingPhoto ? " on" : ""}`} onClick={() => onChange({ theme: t.id, photo: usingPhoto ? null : value.photo })} title={t.name}>
            <i style={{ background: t.swatch }} /><span>{t.name}</span>
          </button>
        ))}
        <button aria-pressed={usingPhoto} className={`sw${usingPhoto ? " on" : ""}`} onClick={() => file.current?.click()} title="תמונה משלכם"><Ico n="camera" /><span>{keepExact ? "הכריכה הנוכחית" : "תמונה שלי"}</span></button>
        <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => { const f = e.target.files?.[0]; if (f) onChange({ ...value, photo: await toCoverJpeg(f) }); e.target.value = ""; }} />
      </div>
    </div>
  );
}
