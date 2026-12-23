"use client";
import { useEffect, useRef, useState } from "react";
import Ico from "./Ico";
import { ask as askDlg } from "./Dialog";

type M = { id: string; name: string; email: string; role: string; me: boolean };
type F = { id: string; ownerId: string; ownerName: string; me: "owner" | "member"; members: M[] } | null;

/** Account page: the family account. The owner invites (a link), sees and removes members; a member sees whose Yoto the cards go to. */
export default function FamilyPanel() {
  const [d, setD] = useState<{ family: F; yoto: boolean } | null>(null);
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => fetch("/api/family").then((r) => r.json()).then(setD).catch(() => {});
  useEffect(() => { load(); }, []);
  // arriving from a link to #family (the home page card, a push): the panel loads late, so scroll to it then, light it up and focus its button
  const box = useRef<HTMLDivElement>(null);
  const went = useRef(false);
  useEffect(() => {
    if (!d || went.current || location.hash !== "#family" || !box.current) return;
    went.current = true;
    const el = box.current;
    setTimeout(() => {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("flash");
      (el.querySelector(".btn.primary") as HTMLElement | null)?.focus({ preventScroll: true });
      setTimeout(() => el.classList.remove("flash"), 2400);
    }, 120);
  }, [d]);
  async function act(body: any, ask?: string) {
    if (ask && !await askDlg(ask)) return;
    setMsg("");
    const r = await fetch("/api/family", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(j.error || "משהו השתבש");
    if (j.link) setLink(j.link);
    load();
  }
  if (!d) return null;
  const f = d.family;
  const text = `הצטרפו לחשבון המשפחתי שלנו ב-Myostudio, וכל כרטיס שתיצרו יעלה ישר לנגן ה-Yoto שלנו: ${link}`;
  return (
    <div className="panel" id="family" ref={box}>
      <h2 className="h3"><Ico n="grandma" />חשבון משפחתי</h2>
      {!f && <>
        <p className="muted small">כמו באפליקציה של Yoto: מזמינים בני משפחה (בן/בת זוג, סבא וסבתא), והם יוצרים כאן כרטיסים שעולים ישר לנגן ה-Yoto שלכם, בלי לחבר Yoto בעצמם. כולם רואים את הכרטיסים של המשפחה.</p>
        {d.yoto ? <button className="btn primary" onClick={() => act({ action: "invite" })}><Ico n="plus" />להזמין בן/בת משפחה</button>
          : <p className="note small">קודם צריך לחבר את חשבון ה-Yoto שלכם, ואז אפשר להזמין.</p>}
      </>}
      {f && <>
        <p className="small">{f.me === "owner" ? "הכרטיסים של כל המשפחה עולים לחשבון ה-Yoto שלך. כרטיס שבן/בת משפחה יוצר/ת נשאר אצלך גם אם יעזבו." : <>הכרטיסים שלך עולים לחשבון ה-Yoto של <b translate="no">{f.ownerName}</b>.</>}</p>
        <ul className="famlist">
          {f.members.map((m) => (
            <li key={m.id}>
              <span><b translate="no">{m.name}</b>{m.me ? " (את/ה)" : ""}{m.role === "owner" ? <span className="pill ok" style={{ marginInlineStart: 6 }}>מנהל/ת החשבון</span> : null}</span>
              {f.me === "owner" && m.role !== "owner" && <button className="linkbtn small" onClick={() => act({ action: "remove", userId: m.id }, `להוציא את ${m.name} מהחשבון המשפחתי? כרטיסים שכבר יצר/ה יישארו ב-Yoto.`)}>להוציא</button>}
            </li>
          ))}
        </ul>
        <button className="btn primary" onClick={() => act({ action: "invite" })}><Ico n="plus" />להזמין עוד מישהו</button>
      </>}
      {link && (
        <div className="msgbox">
          <p className="small" style={{ margin: 0 }}>שלחו את הקישור למי שרוצים להזמין. הוא עובד פעם אחת, ל-14 יום:</p>
          <input type="text" aria-label="קישור הזמנה" readOnly dir="ltr" value={link} onFocus={(e) => e.target.select()} />
          <div className="row" style={{ gap: 8 }}>
            <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"><Ico n="whatsapp" />לשלוח בוואטסאפ</a>
            <button className="btn ghost" onClick={() => navigator.clipboard?.writeText(link).then(() => setMsg("הקישור הועתק"))}><Ico n="link" />להעתיק</button>
          </div>
        </div>
      )}
      {msg && <p className="small" role="status">{msg}</p>}
      {f && <p className="small" style={{ marginTop: 14 }}>
        <button className="linkbtn small" onClick={() => act({ action: "leave" }, f.me === "owner" ? "לסגור את החשבון המשפחתי? כל אחד יחזור לחשבון שלו, וכדי ליצור כרטיסים יצטרך לחבר Yoto בעצמו." : "לצאת מהחשבון המשפחתי? כדי ליצור כרטיסים תצטרכו לחבר Yoto משלכם.")}>
          {f.me === "owner" ? "לסגור את החשבון המשפחתי" : "לצאת מהחשבון המשפחתי"}
        </button>
      </p>}
    </div>
  );
}
