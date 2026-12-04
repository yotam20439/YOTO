"use client";
import { flag, countryName } from "@/lib/flag";
import { useEffect, useState } from "react";
import Tip from "./Tip";
import Ico from "./Ico";

type P = { id: string; name: string; email: string; path: string; mobile: boolean; lang: string; country: string | null; ago: number; me: boolean };
const PLACE: [RegExp, string][] = [[/^\/home/, "הכרטיסים שלי"], [/^\/new/, "יוצר/ת כרטיס חדש"], [/^\/jobs/, "בתהליך יצירה"], [/^\/cards/, "עורך/ת כרטיס"],
  [/^\/library/, "בספרייה"], [/^\/c\//, "בעמוד כרטיס משותף"], [/^\/admin/, "באדמין"], [/^\/account/, "בעמוד החשבון"], [/^\/reset/, "מאפס/ת סיסמה"], [/^\/$/, "בדף הפתיחה"]];
const place = (p: string) => PLACE.find(([r]) => r.test(p || ""))?.[1] || p;
const ago = (s: number) => (s < 15 ? "עכשיו" : s < 60 ? `לפני ${s} שניות` : "לפני דקה");

/** The live panel: refreshed every 15 seconds. */
export default function LiveNow() {
  const [d, setD] = useState<{ people: P[]; guests: number; guestFrom?: Record<string, number> } | null>(null);
  useEffect(() => {
    let on = true;
    const load = () => fetch("/api/admin/live").then((r) => r.json()).then((x) => on && setD(x)).catch(() => {});
    load(); const t = setInterval(load, 15_000);
    return () => { on = false; clearInterval(t); };
  }, []);
  const total = d ? d.people.length + d.guests : 0;
  return (
    <div className="panel live">
      <h3><span className="livedot" /> מחוברים עכשיו<Tip text="מי שהאתר פתוח אצלו ומול העיניים בשתי הדקות האחרונות. משתמש עם כמה לשוניות או מכשירים נספר פעם אחת. אורחים הם מבקרים שלא התחברו. מתעדכן לבד כל 15 שניות." /></h3>
      {!d ? <p className="muted small">טוען…</p> : <>
        <div className="kpis mini">
          <div className="kpi c1"><b>{total}</b><span>באתר עכשיו</span></div>
          <div className="kpi c3"><b>{d.people.length}</b><span>משתמשים מחוברים</span></div>
          <div className="kpi c4"><b>{d.guests}</b><span>אורחים</span></div>
        </div>
        {d.guests > 0 && d.guestFrom && Object.keys(d.guestFrom).length > 0 && <p className="small" style={{ margin: "6px 0" }}>{"אורחים מ: "}{Object.entries(d.guestFrom).sort((a, b) => b[1] - a[1]).map(([c, n]) => <span key={c} title={countryName(c)} style={{ marginInlineEnd: 10 }}>{`${flag(c)} ${n}`}</span>)}</p>}
        {d.people.length ? <table className="tbl"><thead><tr><th>שם</th><th>איפה</th><th>מתי</th></tr></thead>
          <tbody>{d.people.map((p) => <tr key={p.email}>
            <td>{p.country && <span title={countryName(p.country)} style={{ marginInlineEnd: 6 }}>{`${flag(p.country)}\u00a0`}</span>}<a href={`/admin/users/${p.id}`}><b translate="no">{p.name}</b></a>{p.me && <span className="muted small"> (את/ה)</span>}<div className="muted small" dir="ltr" translate="no">{p.email}</div></td>
            <td className="small">{place(p.path)} {p.mobile ? <Ico n="phone" /> : <Ico n="laptop" />}{p.lang === "en" ? <span className="muted"> · EN</span> : ""}</td>
            <td className="small muted">{ago(p.ago)}</td></tr>)}</tbody></table>
          : <p className="muted small">אף משתמש מחובר לא נמצא באתר כרגע.</p>}
      </>}
    </div>
  );
}
