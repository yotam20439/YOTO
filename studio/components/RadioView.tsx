"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { Px } from "./Doodles";
import { Note } from "./Loader";
import { radioToggle, STREAM, useRadio } from "@/lib/radio";

const DAY: [number, string, string][] = [[420, "sun", "מתארגנים לבוקר"], [540, "notes", "שירים וסיפורים"], [780, "balloon", "חוזרים מהגן"], [1110, "star", "ערב והירדמות"], [1230, "moon", "צלילי לילה"]];
const hm = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
function partNow() {
  const [h, m] = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format().split(":").map(Number);
  let k = DAY.length - 1; // before the morning it is still last night
  DAY.forEach((d, i) => { if (h * 60 + m >= d[0]) k = i; });
  return k;
}

/** The radio page: the big play button, what is on now, the day's parts, and the address for a Yoto card. */
export default function RadioView({ trying }: { trying?: boolean }) {
  const r = useRadio();
  const [part, setPart] = useState(-1), [copied, setCopied] = useState(false);
  useEffect(() => { setPart(partNow()); const t = setInterval(() => setPart(partNow()), 30_000); return () => clearInterval(t); }, []);
  async function copy() {
    try { await navigator.clipboard.writeText(STREAM); } catch { const i = document.getElementById("radio-url") as HTMLInputElement; i.select(); document.execCommand("copy"); }
    setCopied(true); setTimeout(() => setCopied(false), 2500);
  }
  return (
    <div className="radiopage">
      <h1>הרדיו לילדים{trying && <> <span className="radiopill">בבדיקה</span></>}</h1>
      <p className="lead">סיפורים, שירים וצחוקים בעברית, כל היום</p>
      <div className="panel radiolive">
        <button className={`radiobig${r.on ? " on" : ""}`} onClick={radioToggle} aria-label={r.on ? "השתקת הרדיו" : "הפעלת הרדיו"}>
          {r.on && !r.wait && <span aria-hidden="true"><span className="lnote n1"><Note color="#ff5c8a" /></span><span className="lnote n2"><Note color="#ffd23f" /></span><span className="lnote n3"><Note color="#4cc9f0" /></span></span>}
          <Ico n={r.on ? "stop" : "play"} size={48} />
        </button>
        <div>
          <span>{r.on && r.wait ? "מתחברים…" : r.air === false ? "השידור יחזור עוד רגע" : "בשידור עכשיו"}</span>
          <div className="radiotitle">{r.now || "רדיו לילדים"}</div>
          {r.listeners > 0 && <p className="small" style={{ margin: "6px 0 0" }}><Ico n="headphones" />{r.listeners === 1 ? "מאזין אחד עכשיו" : `${r.listeners} מאזינים עכשיו`}</p>}
        </div>
      </div>
      {r.on && <p className="okbox">אפשר להמשיך לעמודים אחרים באתר, והרדיו ימשיך לנגן.</p>}
      <ul className="panel radioparts">
        {DAY.map(([t, i, name], k) => <li key={t} className={k === part ? "now" : ""}><Px name={i} size={34} tile={i !== "notes"} /><span>{name}</span>{k === part && <b className="radiopill">עכשיו</b>}<time>{hm(t)}</time></li>)}
      </ul>
      <div className="panel">
        <h2><Ico n="headphones" />להאזנה ביוטו</h2>
        <p>באפליקציה של יוטו יוצרים פלייליסט חדש, לוחצים Add Stream ומדביקים את הכתובת:</p>
        <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
          <input id="radio-url" type="text" readOnly dir="ltr" value={STREAM} aria-label="כתובת השידור" style={{ flex: "1 1 220px", width: "auto", margin: 0 }} />
          <button className="btn primary" onClick={copy}>{copied ? "הועתק" : "העתקה"}</button>
        </div>
      </div>
      <p className="small" style={{ textAlign: "center" }}><a href="https://radio-admin-production.up.railway.app/credits" target="_blank" rel="noopener">קרדיטים למוזיקה</a></p>
    </div>
  );
}
