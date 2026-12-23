"use client";
import { useEffect, useRef, useState } from "react";
import Ico from "./Ico";

type Item = { key: string; dismiss: string[]; kind: string; tag: string; title: string; body: string; href?: string; cta?: string; img?: string; imgs?: string[]; icon?: string };
const TONE: Record<string, string> = { post: "grape", episode: "mint", request: "sky", activity: "sun", libraries: "pink", library: "pink", rec: "sky", welcome: "sun", family: "mint", level: "sun" };

/** "What's new": a stack of big cards. Swipe (or "next") sends the top one away for good; tapping it opens what it's about. */
export default function FeedStack() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const [dx, setDx] = useState(0);
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const total = useRef(0);
  useEffect(() => {
    fetch("/api/feed").then((r) => r.json()).then((d) => { setItems(d.items || []); total.current = (d.items || []).length; }).catch(() => setItems([]));
  }, []);
  if (!items || !total.current) return null;
  const top = items[0];
  function next(dir = 1) {
    if (!top || gone) return;
    setGone(dir > 0 ? "r" : "l");
    fetch("/api/feed", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keys: top.dismiss }) }).catch(() => {});
    setTimeout(() => { setItems((l) => (l || []).slice(1)); setGone(null); setDx(0); }, 340);
  }
  const done = total.current - items.length;
  return (
    <section className="feed">
      <div className="feedhead">
        <h2>מה חדש</h2>
        {top && <span className="muted">{`${done + 1} מתוך ${total.current}`}</span>}
      </div>
      {!top ? (
        <div className="feedend"><Ico n="check" />ראיתם הכל. נעדכן כאן כשיהיה משהו חדש.</div>
      ) : (
        <>
          <div className="fstack">
            {items.slice(0, 3).map((it, i) => {
              const isTop = i === 0;
              const st: React.CSSProperties = isTop
                ? { transform: gone ? `translateX(${gone === "r" ? -130 : 130}%) rotate(${gone === "r" ? -14 : 14}deg)` : `translateX(${dx}px) rotate(${dx / 18}deg)`, opacity: gone ? 0 : 1, transition: start.current ? "none" : undefined, zIndex: 5 }
                : { transform: `translateY(${i * 14}px) scale(${1 - i * 0.05}) rotate(${i % 2 ? 2.5 : -2.5}deg)`, zIndex: 5 - i };
              return (
                <article key={it.key} className={`fcard ${TONE[it.kind] || "sun"}`} style={st} aria-hidden={!isTop} inert={!isTop}
                  onPointerDown={isTop ? (e) => { start.current = { x: e.clientX, y: e.clientY, t: Date.now() }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); } : undefined}
                  onPointerMove={isTop ? (e) => { if (start.current) setDx(e.clientX - start.current.x); } : undefined}
                  onPointerUp={isTop ? (e) => {
                    const s = start.current; start.current = null;
                    if (!s) return;
                    const d = e.clientX - s.x;
                    if (Math.abs(d) > 70) return next(d < 0 ? 1 : -1);
                    setDx(0);
                    if (Math.abs(d) < 8 && Math.abs(e.clientY - s.y) < 8 && !(e.target as HTMLElement).closest("button") && it.href) location.href = it.href;
                  } : undefined}
                  onPointerCancel={() => { start.current = null; setDx(0); }}>
                  <i className="fstripe" aria-hidden="true" />
                  <div className="fbody">
                    <div className="ftext">
                      <span className="ftag">{it.tag}</span>
                      <h3 dir="auto">{it.title}</h3>
                      <p dir="auto">{it.body}</p>
                    </div>
                    <div className="fpic">
                      {it.imgs ? <div className="ffan">{it.imgs.slice(0, 3).map((s, j) => <img key={j} src={s} alt={`תמונה ${j + 1} מתוך: ${it.title}`} style={{ transform: `rotate(${(j - 1) * 8}deg) translateX(${(j - 1) * -16}px)`, zIndex: 3 - Math.abs(j - 1) }} />)}</div>
                        : it.img ? <img src={it.img} alt={`תמונה: ${it.title}`} />
                        : <span className="ficon"><Ico n={it.icon || "bell"} size={64} /></span>}
                    </div>
                  </div>
                  <div className="factions">
                    {it.href && <a className="btn primary" href={it.href} onClick={(e) => e.stopPropagation()}>{it.cta || "לפתוח"}</a>}
                    <button className="btn ghost" onClick={(e) => { e.stopPropagation(); next(1); }}>{items.length > 1 ? "הבא" : "סיימתי"}</button>
                  </div>
                </article>
              );
            })}
          </div>
          <div className="fdots" aria-hidden="true">{Array.from({ length: total.current }, (_, j) => <i key={j} className={j === done ? "on" : j < done ? "past" : ""} />)}</div>
        </>
      )}
    </section>
  );
}
