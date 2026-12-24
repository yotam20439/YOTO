"use client";
import PasswordInput from "./PasswordInput";
import NewPassword from "./NewPassword";
import { pwChecks } from "@/lib/pwrules";
import { useState } from "react";
import { AGES } from "@/lib/ages";
import Ico from "./Ico";
import { NotifyButton } from "./AppBits";
import FamilyPanel from "./FamilyPanel";
import YotoAccountName, { type YAccount } from "./YotoAccountName";

const call = async (method: string, body: any) => {
  const r = await fetch("/api/account", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  return r.ok ? null : d.error || "משהו השתבש";
};

export default function AccountView({ name, email, yoto, yotoAccount, cards, shared, kidAge, weekly, emailOk }: { name: string; email: string; yoto: boolean; yotoAccount?: YAccount | null; cards: number; shared: number; kidAge: string | null; weekly: boolean; emailOk?: boolean }) {
  const [wk, setWk] = useState(weekly);
  const [mailOk, setMailOk] = useState(!!emailOk);
  const [kid, setKid] = useState(kidAge || "");
  const [nm, setNm] = useState(name), [nameMsg, setNameMsg] = useState("");
  const [cur, setCur] = useState(""), [pw, setPw] = useState(""), [pw2, setPw2] = useState(""), [pwMsg, setPwMsg] = useState<[string, boolean] | null>(null);
  // one string, so the English version can translate it whole
  const delText = `המחיקה מוחקת מהאתר את המשתמש, ${cards === 1 ? "את הכרטיס שיצרתם כאן" : cards ? `את ${cards} הכרטיסים שיצרתם כאן` : "את מה שיצרתם כאן"}${shared === 1 ? ", את הכרטיס ששיתפתם בספרייה" : shared ? `, את ${shared} הכרטיסים ששיתפתם בספרייה` : ""}, את הלבבות, הבקשות וההתראות שלכם, ואת החיבור ל-Yoto. אי אפשר לבטל את זה.`;
  const [del, setDel] = useState(false), [delPw, setDelPw] = useState(""), [delErr, setDelErr] = useState(""), [busy, setBusy] = useState(false);
  return (
    <div className="wrap account" style={{ maxWidth: 620 }}>
      <h1><Ico n="user" />החשבון שלי</h1>

      <div className="panel">
        <h2 className="h3">הפרטים שלי</h2>
        <label htmlFor="ac-name">שם</label>
        <div className="row" style={{ gap: 10 }}>
          <input id="ac-name" type="text" autoComplete="name" value={nm} onChange={(e) => { setNm(e.target.value); setNameMsg(""); }} style={{ flex: 1 }} />
          <button className="btn primary" disabled={!nm.trim() || nm === name} onClick={async () => { const e = await call("PATCH", { name: nm }); setNameMsg(e || "✅ נשמר"); if (!e) setTimeout(() => location.reload(), 600); }}>שמירה</button>
        </div>
        {nameMsg && <p className="small" role="status">{nameMsg}</p>}
        <label>מייל</label>
        <p dir="ltr" translate="no" style={{ margin: "4px 0 0", textAlign: "start" }}><b>{email}</b></p>
        <label htmlFor="ac-age"><Ico n="baby" />טווח גילים מועדף לתוכן <span className="muted small">(לא חובה)</span></label>
        <select id="ac-age" value={kid} onChange={(e) => { setKid(e.target.value); call("PATCH", { kidAge: e.target.value }); }}>
          <option value="">בלי העדפה</option>
          {AGES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
        </select>
        <p className="muted small" style={{ margin: "4px 0 0" }}>בספרייה יופיעו קודם כרטיסים שמתאימים לטווח הזה.</p>
        <label><Ico n="bell" />התראות</label>
        <label className="check" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 400, marginTop: 4 }}>
          <input type="checkbox" role="switch" className="switch" checked={wk} onChange={(e) => { setWk(e.target.checked); call("PATCH", { weekly: e.target.checked }); }} />
          <span>כשנוספים כרטיסים חדשים לספרייה</span>
        </label>
        <p className="muted small" style={{ margin: "4px 0 0" }}>לכל היותר פעם ביום, בערב, ורק על כרטיסים שעוד לא ראיתם. צריך להפעיל התראות באתר (באייפון: אחרי ששומרים את האתר כאפליקציה במסך הבית).</p>
        <div style={{ marginTop: 8 }}><NotifyButton label="🔔 להפעיל התראות במכשיר הזה" /></div>
        <label id="mail"><Ico n="letters" />מיילים</label>
        <label className="check" style={{ display: "flex", gap: 8, alignItems: "center", fontWeight: 400, marginTop: 4 }}>
          <input type="checkbox" role="switch" className="switch" checked={mailOk} onChange={(e) => { setMailOk(e.target.checked); call("PATCH", { emailOk: e.target.checked }); }} />
          <span>לשמוע ראשון/ה על דברים גדולים באתר, במייל מדי פעם</span>
        </label>
        <p className="muted small" style={{ margin: "4px 0 0" }}>רק כשיש משהו ששווה לשמוע: חידוש גדול באתר, תזכורת שימושית או עדכון חשוב על החשבון. אין ניוזלטר ואין עדכונים קבועים במייל: כל השאר קורה כאן באתר ובאפליקציה.</p>
        <label>חשבון ה-Yoto</label>
        <p style={{ margin: "4px 0 0" }}>{yoto ? <><Ico n="check" />{"מחובר"}</> : <><Ico n="x" />{"לא מחובר"}</>} · <a href={`/api/yoto/connect?back=/account${yoto ? "&switch=1" : ""}`}>{yoto ? "חיבור מחדש או החלפת חשבון" : "חיבור עכשיו"}</a></p>
        {yoto && yotoAccount && <p className="small" style={{ margin: "4px 0 0" }}><span>החשבון המחובר:</span> <YotoAccountName a={yotoAccount} /></p>}
        {yoto && yotoAccount && <p className="muted small" style={{ margin: "4px 0 0" }}>זה צריך להיות אותו חשבון שבאפליקציית Yoto. אחרת הכרטיסים לא יופיעו אצלכם.</p>}
        {yoto && <p className="muted small" style={{ margin: "4px 0 0" }}>אם תשכחו את הסיסמה, אפשר להיכנס דרך חשבון ה-Yoto ולבחור סיסמה חדשה.</p>}
      </div>

      <FamilyPanel />
      <div className="panel">
        <h2 className="h3"><Ico n="key" />החלפת סיסמה</h2>
        {/* A real form with the email as username, so the browser offers to update the saved password */}
        <form onSubmit={async (ev) => { ev.preventDefault(); if (!cur || !pwChecks(pw, pw2).ok) return; const e = await call("PATCH", { password: cur, newPassword: pw }); setPwMsg(e ? [e, false] : ["✅ הסיסמה הוחלפה. אם הדפדפן שואל אם לעדכן את הסיסמה השמורה, כדאי לאשר.", true]); if (!e) { setCur(""); setPw(""); setPw2(""); } }}>
        <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
        <label htmlFor="ac-cur">הסיסמה הנוכחית</label>
        <PasswordInput id="ac-cur" name="current-password" value={cur} onChange={(e) => setCur(e.target.value)} dir="ltr" autoComplete="current-password" />
        <NewPassword pw={pw} setPw={setPw} pw2={pw2} setPw2={setPw2} label="סיסמה חדשה" name="new-password" />
        {pwMsg && <div role={pwMsg[1] ? "status" : "alert"} className={pwMsg[1] ? "okbox small" : "err"}>{pwMsg[0]}</div>}
        <button type="submit" className="btn primary" style={{ marginTop: 14 }} disabled={!cur || !pwChecks(pw, pw2).ok}>החלפת סיסמה</button>
        </form>
      </div>

      <div className="panel danger">
        <h2 className="h3"><Ico n="trash" />מחיקת החשבון</h2>
        <p className="small">{delText}</p>
        <p className="small muted">הכרטיסים עצמם נשארים בחשבון ה-Yoto שלכם, וכרטיסים שחברים כבר הוסיפו מהספרייה נשארים אצלם.</p>
        {!del ? <button className="btn ghost" onClick={() => setDel(true)}>אני רוצה למחוק את החשבון</button> : <>
          <label htmlFor="ac-del">כדי לאשר, הקלידו את הסיסמה</label>
          <PasswordInput id="ac-del" value={delPw} onChange={(e) => { setDelPw(e.target.value); setDelErr(""); }} dir="ltr" autoComplete="current-password" />
          {delErr && <div className="err" role="alert">{delErr}</div>}
          <div className="row" style={{ gap: 10, marginTop: 14 }}>
            <button className="btn delbtn" disabled={!delPw || busy} onClick={async () => { setBusy(true); const e = await call("DELETE", { password: delPw }); setBusy(false); if (e) return setDelErr(e); location.href = "/?deleted=1"; }}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : "מחיקה לצמיתות"}</button>
            <button className="btn ghost" onClick={() => { setDel(false); setDelPw(""); }}>ביטול</button>
          </div>
        </>}
      </div>
    </div>
  );
}
