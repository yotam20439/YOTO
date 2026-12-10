"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { ask } from "./Dialog";

type Post = { id: number; title: string; body: string | null; icon: string | null; url: string | null; created_at: string; audience_text?: string; in_feed?: boolean };
type Country = { cc: string; flag: string; name: string; n: number };
const ICONS = ["bell", "sparkle", "party", "mic", "books", "headphones", "gift", "heart", "star", "moon", "bulb", "calendar", "menorah", "note", "grandma", "warn"];
const when = (d: string) => new Date(d).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const LV = ["ביצת פיקסל", "אפרוח מצייץ", "ציפור שרה", "תוכי פטפטן", "ינשוף סיפורים", "עוף החול המוזיקלי", "דרקון האגדות"];
const EMPTY = { minLevel: "", maxLevel: "", countries: [] as string[], lang: "", minCards: "", maxCards: "", joinedWithinDays: "", inactiveDays: "", activeWithinDays: "", yoto: false, emails: "" };

/** Admin: a post for the home-page stack and/or a push, to everyone or to a slice of users. */
export default function PostsAdmin({ posts, countries }: { posts: Post[]; countries: Country[] }) {
  const [list, setList] = useState(posts);
  const [f, setF] = useState({ title: "", body: "", icon: "bell", url: "", push: false, feed: true });
  const [aud, setAud] = useState(EMPTY);
  const [who, setWho] = useState(false);
  const [size, setSize] = useState<{ users: number; push: number } | null>(null);
  const [st, setSt] = useState("");
  const audience = who ? aud : null;
  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/admin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preview: true, audience }) })
        .then((r) => r.json()).then(setSize).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [JSON.stringify(audience)]);
  const A = (k: keyof typeof EMPTY, v: any) => setAud({ ...aud, [k]: v });
  async function send() {
    if (!f.title.trim()) return setSt("צריך כותרת");
    if (!f.feed && !f.push) return setSt("צריך לבחור לפחות אחד: קלף בעמוד הבית או התראה לטלפון");
    const where = [f.feed && "קלף בעמוד הבית", f.push && `התראה ל-${size?.push ?? "?"} מכשירים`].filter(Boolean).join(" + ");
    if (!await ask(`לשלוח ל-${size?.users ?? "?"} משתמשים: ${where}?`)) return;
    setSt("…");
    const r = await fetch("/api/admin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, audience }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setSt(d.error || "משהו השתבש");
    setList((l) => [{ id: d.id, title: f.title, body: f.body, icon: f.icon, url: f.url || null, created_at: new Date().toISOString(), audience_text: who ? "קהל מסוים" : "כולם", in_feed: f.feed }, ...l]);
    setF({ title: "", body: "", icon: "bell", url: "", push: false, feed: true });
    setSt(f.push ? `נשלח. התראה הגיעה ל-${d.sent} מכשירים.` : "פורסם.");
  }
  async function del(id: number) {
    if (!await ask("למחוק את הפרסום? הקלף ייעלם מעמוד הבית של כולם (התראה שכבר נשלחה לא חוזרת).", { ok: "מחיקה", danger: true })) return;
    await fetch("/api/admin/posts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ delete: id }) });
    setList((l) => l.filter((p) => p.id !== id));
  }
  return (
    <>
      <div className="msgbox">
        <input type="text" placeholder="כותרת, למשל: נומי – פרק 2 יצא!" value={f.title} maxLength={80} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <textarea rows={3} placeholder="כמה מילים (לא חובה)" value={f.body} maxLength={400} onChange={(e) => setF({ ...f, body: e.target.value })} />
        <input type="text" dir="ltr" placeholder="קישור (לא חובה): /c/... או https://..." value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {ICONS.map((n) => <button key={n} type="button" className={`agechip${f.icon === n ? " on" : ""}`} onClick={() => setF({ ...f, icon: n })} aria-label={n}><Ico n={n} size={22} /></button>)}
        </div>

        <b className="small">איפה</b>
        <div className="row" style={{ gap: 14, flexWrap: "wrap" }}>
          <label className="small chk"><input type="checkbox" checked={f.feed} onChange={(e) => setF({ ...f, feed: e.target.checked })} />קלף בעמוד הבית</label>
          <label className="small chk"><input type="checkbox" checked={f.push} onChange={(e) => setF({ ...f, push: e.target.checked })} />התראה לטלפון</label>
        </div>

        <b className="small">למי</b>
        <div className="row" style={{ gap: 6 }}>
          <button type="button" className={`agechip${!who ? " on" : ""}`} onClick={() => setWho(false)}>לכולם</button>
          <button type="button" className={`agechip${who ? " on" : ""}`} onClick={() => setWho(true)}><Ico n="search" />לקהל מסוים</button>
        </div>
        {who && <div className="audbox">
          <label className="small">מדינות</label>
          <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
            {countries.map((c) => <button key={c.cc} type="button" className={`agechip${aud.countries.includes(c.cc) ? " on" : ""}`} title={c.name}
              onClick={() => A("countries", aud.countries.includes(c.cc) ? aud.countries.filter((x) => x !== c.cc) : [...aud.countries, c.cc])}>{`${c.flag} ${c.n}`}</button>)}
          </div>
          <label className="small">שפת האתר</label>
          <select value={aud.lang} onChange={(e) => A("lang", e.target.value)}><option value="">כל השפות</option><option value="he">עברית</option><option value="en">אנגלית</option></select>
          <label className="small">כמה כרטיסים יצרו</label>
          <div className="row" style={{ gap: 8 }}><input type="number" min={0} placeholder="מ-" value={aud.minCards} onChange={(e) => A("minCards", e.target.value)} /><input type="number" min={0} placeholder="עד" value={aud.maxCards} onChange={(e) => A("maxCards", e.target.value)} /></div>
          <label className="small">דרגה בסטודיו</label>
          <div className="row" style={{ gap: 8 }}>
            <select value={aud.minLevel} onChange={(e) => A("minLevel", e.target.value)}><option value="">מכל דרגה</option>{LV.map((n, i) => <option key={i} value={i}>{`מ${n}`}</option>)}</select>
            <select value={aud.maxLevel} onChange={(e) => A("maxLevel", e.target.value)}><option value="">עד הכי גבוהה</option>{LV.map((n, i) => <option key={i} value={i}>{`עד ${n}`}</option>)}</select>
          </div>
          <label className="small">פעילות (ימים)</label>
          <div className="row" style={{ gap: 8 }}>
            <input type="number" min={0} placeholder="נרשמו ב-X הימים האחרונים" value={aud.joinedWithinDays} onChange={(e) => A("joinedWithinDays", e.target.value)} />
            <input type="number" min={0} placeholder="לא נכנסו כבר X ימים" value={aud.inactiveDays} onChange={(e) => A("inactiveDays", e.target.value)} />
          </div>
          <label className="small chk"><input type="checkbox" checked={aud.yoto} onChange={(e) => A("yoto", e.target.checked)} />רק מי שחיבר Yoto</label>
          <label className="small">או משתמשים מסוימים (מיילים, מופרדים בפסיק)</label>
          <textarea rows={2} dir="ltr" value={aud.emails} onChange={(e) => A("emails", e.target.value)} placeholder="dana@gmail.com, ..." />
        </div>}
        <p className="small" style={{ margin: 0 }}><Ico n="user" />{size ? `יגיע ל-${size.users} משתמשים${f.push ? `, מתוכם ${size.push} עם התראות פעילות` : ""}.` : "סופר…"}</p>
        {st && <p className="small">{st}</p>}
        <button className="btn primary" onClick={send}><Ico n="send" />לשלוח</button>
      </div>
      <ul className="small replist" style={{ marginTop: 14 }}>
        {list.map((p) => <li key={p.id} className="row between"><span><Ico n={p.icon || "bell"} /><b dir="auto">{p.title}</b> <span className="muted">· {when(p.created_at)} · {p.audience_text || "כולם"}{p.in_feed === false ? " · רק התראה" : ""}</span></span><button className="linkbtn" onClick={() => del(p.id)}><Ico n="trash" /></button></li>)}
        {!list.length && <li className="muted">עוד אין פרסומים.</li>}
      </ul>
    </>
  );
}
