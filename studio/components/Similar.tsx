"use client";
import Ico from "./Ico";

export type Match = { id: string; title: string; tracks: number; reason: "link" | "tracks" | "name"; matched?: number; of?: number };

const send = (type: string, meta: any) => {
  try { navigator.sendBeacon("/api/t", new Blob([JSON.stringify({ type, path: location.pathname, meta })], { type: "application/json" })); } catch {}
};

/** "There is already a card like this in the library": add it in one tap instead of building (and storing) it again. */
export default function Similar({ matches, where, onSkip, skipLabel }: { matches: Match[]; where: "new" | "job" | "empty"; onSkip?: () => void; skipLabel?: string }) {
  if (!matches.length) return null;
  const top = matches[0].reason;
  const head = where === "empty" ? "אולי זה מה שחיפשתם? זה כבר מוכן בספרייה"
    : top === "link" ? "הכרטיס הזה כבר קיים בספרייה!"
    : top === "tracks" ? "יש כבר בספרייה כרטיס עם אותן רצועות"
    : "אולי זה כבר קיים בספרייה?";
  return (
    <div className="similar">
      <b className="simhead"><Ico n="books" />{head}</b>
      <p className="small muted" style={{ margin: "2px 0 8px" }}>מוסיפים אותו ל-Yoto שלכם בלחיצה, בלי לחכות להורדה ולהעלאה.</p>
      {matches.map((m) => (
        <a key={m.id} className="simrow" href={`/c/${m.id}`} onClick={() => send("similar_open", { id: m.id, where })}>
          <img src={`/api/img/library/${m.id}`} alt={`כריכה: ${m.title}`} />
          <span><b dir="auto">{m.title}</b>
            <small className="muted">{m.reason === "tracks" && m.of ? `${m.matched} מתוך ${m.of} הרצועות שלכם כבר שם` : m.reason === "link" ? "מאותו קישור בדיוק" : m.tracks === 1 ? "רצועה אחת" : `${m.tracks} רצועות`}</small></span>
          <span className="btn sm primary simgo">להוסיף</span>
        </a>
      ))}
      {onSkip && <button className="linkbtn small" onClick={() => { send("similar_skip", { id: matches[0].id, where }); onSkip(); }}>{skipLabel || "לא, אני רוצה ליצור כרטיס משלי"}</button>}
    </div>
  );
}
