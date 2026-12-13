"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { ask, askText } from "./Dialog";

/** Admin: personal-card requests. Write the story in the studio (don't publish it), then send it from here to the family's Yoto. */
export default function PersonalAdmin() {
  const [d, setD] = useState<any>(null);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const load = () => fetch("/api/admin/personal").then((r) => r.json()).then(setD);
  useEffect(() => { load(); }, []);
  const post = async (body: any, ok: string) => {
    setMsg("");
    const r = await fetch("/api/admin/personal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? ok : j.error || "נכשל");
    load();
  };
  if (!d) return null;
  const open = d.requests.filter((r: any) => ["invited", "new", "making"].includes(r.status));
  const brief = (r: any) => `סיפור קצר (3-5 דקות) לילד/ה בשם ${r.child_name}${r.age ? `, גיל ${r.age}` : ""}. אוהב/ת: ${r.loves}.${r.occasion ? ` הרגע: ${r.occasion}.` : ""}${r.details ? ` עוד: ${r.details}` : ""}`;
  return (
    <div className="panel">
      <div className="row between"><h3 style={{ margin: 0 }}><Ico n="sparkle" />כרטיסים אישיים (פיילוט)</h3>
        <span className="small muted">פתוחות: <b>{open.length}</b></span></div>
      <p className="muted small">הכרטיס האישי ניתן רק בהזמנה: מזמינים משפחה (למשל כתודה על שיתוף בספרייה), היא מקבלת התראה וממלאת פרטים ב-/personal. כל השאר רואים "בקרוב, למשתמשים נבחרים".</p>
      <div className="row" style={{ gap: 6, margin: "6px 0 10px" }}>
        <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="המייל של המשפחה" style={{ flex: 1 }} />
        <button className="btn primary small" disabled={!email.trim()} onClick={() => { post({ invite: email.trim() }, "ההזמנה נשלחה"); setEmail(""); }}><Ico n="gift" />הזמנה</button>
      </div>
      {d.candidates?.length > 0 && (
        <div className="small" style={{ marginBottom: 10 }}>
          <b>תורמים לקהילה שעוד לא הוזמנו:</b>
          {d.candidates.map((c: any) => (
            <div key={c.id} className="row between" style={{ gap: 8, padding: "4px 0", flexWrap: "nowrap", alignItems: "center" }}>
              <span style={{ flex: 1, minWidth: 0 }}><bdi>{c.name}</bdi> <span className="muted">· {c.shared} כרטיסים בספרייה · {c.adds} הוספות</span></span>
              <button className="btn ghost small" style={{ flexShrink: 0 }} onClick={async () => await ask(`להזמין את ${c.name}?`) && post({ invite: c.email }, `${c.name} הוזמנ/ה`)}>הזמנה</button>
            </div>
          ))}
        </div>
      )}
      <p className="muted small">כותבים את הסיפור ב<a href="/admin/studio">סטודיו</a> (בלי לפרסם לספרייה), מחכים שיוקרא עד הסוף, ואז בוחרים אותו כאן ושולחים. הכרטיס נבנה ב-Yoto של המשפחה. השם והפרטים נכנסים לתסריט, אז רק מה שצריך לסיפור.</p>
      {msg && <p className="small"><b>{msg}</b></p>}
      {!d.requests.length && <p className="muted small">עוד לא הוזמנו משפחות.</p>}
      {d.requests.map((r: any) => (
        <div key={r.id} style={{ borderTop: "1px dashed var(--line)", padding: "10px 0" }}>
          <div className="row between" style={{ flexWrap: "wrap", gap: 6 }}>
            <b>{r.child_name || r.name}{r.age && ` · ${r.age}`}{r.occasion && ` · ${r.occasion}`}</b>
            <span className="small muted">{r.name} · {new Date(r.created_at).toLocaleDateString("he-IL")} · {r.yoto ? "Yoto מחובר" : "⚠️ Yoto לא מחובר"} · <span className="pill">{({ invited: "הוזמנה, מחכה לפרטים", new: "פרטים התקבלו", making: "בהכנה", sent: "נשלחה", declined: "נדחתה" } as any)[r.status] || r.status}</span></span>
          </div>
          {r.loves && <p className="small" style={{ margin: "4px 0" }}>אוהב/ת: {r.loves}{r.details && <><br />עוד: {r.details}</>}</p>}
          {r.status === "invited" && <button className="btn ghost small" onClick={async () => await ask("לבטל את ההזמנה?") && post({ id: r.id, status: "uninvite" }, "ההזמנה בוטלה")}>ביטול ההזמנה</button>}
          {(r.status === "new" || r.status === "making") && (
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              <button className="btn ghost small" onClick={() => { navigator.clipboard?.writeText(brief(r)); setMsg("התקציר הועתק: מדביקים אותו כבסיס לתסריט בסטודיו"); }}><Ico n="memo" />העתקת תקציר</button>
              {r.status === "new" && <button className="btn ghost small" onClick={() => post({ id: r.id, status: "making" }, "סומן בהכנה")}>בהכנה</button>}
              <select value={pick[r.id] || ""} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })} style={{ maxWidth: 220 }}>
                <option value="">בחירת הפקה מהסטודיו</option>
                {d.originals.map((o: any) => <option key={o.id} value={o.id}>{o.title}</option>)}
              </select>
              <button className="btn primary small" disabled={!pick[r.id]} onClick={async () => await ask(`לשלוח את ההפקה ל-Yoto של ${r.name}?`) && post({ id: r.id, deliver: pick[r.id] }, "נשלח! הכרטיס נבנה עכשיו אצל המשפחה")}><Ico n="send" />שליחה למשפחה</button>
              <button className="btn ghost small" onClick={async () => { const note = await askText("הודעה למשפחה (תופיע בעמוד הבקשה):", "לצערנו לא נוכל להכין את הסיפור הפעם."); if (note !== null) post({ id: r.id, status: "declined", note }, "סומן"); }}>לא נוכל</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
