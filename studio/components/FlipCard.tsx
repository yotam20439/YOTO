"use client";
import { useState, type ReactNode } from "react";
import Ico from "./Ico";

export type CardData = { id: string; title: string; updated_at?: number; tracks: { title: string; icon: string | null; duration: number }[] };
const fmt = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} ש׳` : `${Math.max(1, Math.round(s / 60))} דק׳`);

export default function FlipCard({ card, coverSrc, footer, noEdit, emptyBack, badge }: { card: CardData; coverSrc?: string; footer?: ReactNode; noEdit?: boolean; emptyBack?: ReactNode; badge?: ReactNode }) {
  const [on, setOn] = useState(false);
  const [noCover, setNoCover] = useState(false);
  const total = card.tracks.reduce((s, t) => s + (t.duration || 0), 0);
  return (
    <div>
      <div className={`flip ${on ? "on" : ""}`} onClick={() => setOn(!on)}>
        {/* the keyboard's and the screen reader's way to flip: mouse and touch go through it to the card */}
        <button type="button" className="flipbtn" aria-pressed={on} aria-label={`הפוך כרטיס: ${card.title}`} />
        <div className="inner">
          <div className="face front">
            {noCover ? (
              <div style={{ width: "100%", height: "100%", background: "linear-gradient(160deg,#2b2350,#c483a8)", color: "#ffe14a", display: "grid", placeItems: "center", fontWeight: 800, fontSize: 22, padding: 16, textAlign: "center" }}>{card.title}</div>
            ) : (
              <img src={coverSrc || `/api/img/cover/${card.id}?v=${card.updated_at || 0}`} alt={`כריכה: ${card.title}`} onError={() => setNoCover(true)} />
            )}
            {badge && <div className="coverbadge">{badge}</div>}
            <div className="hint" aria-hidden="true">לחצו כדי להפוך ↻</div>
          </div>
          <div className="face back">
            <p className="fliptitle" translate="no">{card.title}</p>
            {emptyBack}
            <ol tabIndex={on ? 0 : undefined} aria-label="הרצועות">
              {card.tracks.map((t, i) => (
                <li key={i}>
                  <img src={`/api/img/icon/${encodeURIComponent(t.icon || "star")}`} alt={`אייקון: ${t.title}`} />
                  <span translate="no">{i + 1}. {t.title}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
      <div className="cardmeta"><span translate="no">{card.title}</span>{card.tracks.length > 0 && <small>{`${card.tracks.length === 1 ? "רצועה אחת" : `${card.tracks.length} רצועות`} · ${fmt(total)}`}</small>}</div>
      {!noEdit && <a className="editlink" href={`/cards/${card.id}`}><Ico n="pencil" />עריכה: אייקונים, סדר וכריכה</a>}
      {footer}
    </div>
  );
}
