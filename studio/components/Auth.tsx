"use client";
import PasswordInput from "./PasswordInput";
import Glide from "./Glide";
import NewPassword from "./NewPassword";
import { pwChecks } from "@/lib/pwrules";
import { useEffect, useState } from "react";
import Ico from "./Ico";

export default function Auth({ next = "/home", start }: { next?: string; start?: "signup" | "login" }) {
  const [mode, setMode] = useState<"signup" | "login">(start || (next === "/home" ? "signup" : "login"));
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(false);
  const [helpMail, setHelpMail] = useState("");
  const [helpSent, setHelpSent] = useState(false);
  const [recover, setRecover] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [mailOk, setMailOk] = useState(false);
  useEffect(() => {
    // back from "forgot password" without a match
    const r = new URLSearchParams(location.search).get("recover");
    if (r) { setRecover(r); setMode("login"); setForgot(true); }
    if (new URLSearchParams(location.search).get("deleted")) setDeleted(true);
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "signup" && !pwChecks(password, password2).ok) return setErr(password !== password2 ? "שתי הסיסמאות לא זהות" : "הסיסמה עוד לא עומדת בכל הדרישות");
    setErr(""); setBusy(true);
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, name, password, emailOk: mode === "signup" && mailOk }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "משהו השתבש, נסו שוב");
    // a new user first sees what connecting Yoto means (and can skip it for now), then lands where they were going
    location.href = mode === "signup" ? `/connect?back=${encodeURIComponent(next)}` : next;
  }
  return (
    <form className="panel" onSubmit={submit} style={{ maxWidth: 440, margin: "0 auto" }}>
      {deleted && <div className="okbox small" style={{ marginBottom: 12 }}>החשבון נמחק. תודה שהייתם איתנו 💛</div>}
      <div className="tabs">
        <Glide />
        <button type="button" aria-pressed={mode === "signup"} className={mode === "signup" ? "on" : ""} onClick={() => setMode("signup")}>משתמש חדש</button>
        <button type="button" aria-pressed={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>כבר יש לי משתמש</button>
      </div>
      {mode === "signup" && (<><label htmlFor="au-name">איך לקרוא לך?</label><input id="au-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="השם שלך" /></>)}
      <label htmlFor="au-mail">מייל</label>
      <input id="au-mail" type="email" name="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} dir="ltr" />
      {mode === "signup" ? <NewPassword pw={password} setPw={setPassword} pw2={password2} setPw2={setPassword2} /> : (<>
        <label htmlFor="au-pw">סיסמה</label>
        <PasswordInput id="au-pw" required name="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} dir="ltr" />
      </>)}
      {err && <div className="err" role="alert">{err}</div>}
      {mode === "signup" && (
        <label className="small" style={{ display: "flex", gap: 8, alignItems: "flex-start", fontWeight: 400, marginTop: 10, cursor: "pointer" }}>
          <input type="checkbox" checked={mailOk} onChange={(e) => setMailOk(e.target.checked)} style={{ width: "auto", marginTop: 3 }} />
          <span>אני רוצה לשמוע ראשון/ה על דברים גדולים באתר: אפשר לשלוח לי מייל מדי פעם, רק כשיש משהו ששווה לשמוע. בלי ניוזלטר, ומסירים בלחיצה.</span>
        </label>
      )}
      <button className="btn primary big" style={{ width: "100%", marginTop: 16 }} disabled={busy || (mode === "signup" && !pwChecks(password, password2).ok)}>
        {busy ? <span className="spin" role="img" aria-label="טוען" /> : mode === "signup" ? "יוצרים משתמש ומתחילים" : "התחברות"}
      </button>
      {mode === "login" && <p className="small" style={{ marginTop: 10, textAlign: "center" }}><button type="button" className="linkbtn" aria-expanded={forgot} onClick={() => setForgot(!forgot)}>שכחתי סיסמה</button></p>}
      {mode === "login" && forgot && (
        <div className="note small">
          {recover === "none" && <p style={{ margin: "0 0 8px" }}><b>חשבון ה-Yoto הזה לא מחובר לאף משתמש באתר.</b> אולי חיברתם חשבון Yoto אחר?</p>}
          {recover === "retry" && <p style={{ margin: "0 0 8px" }}><b>הכניסה ל-Yoto לא הושלמה.</b> אפשר לנסות שוב.</p>}
          <p style={{ margin: "0 0 8px" }}>אם חיברתם את האתר לחשבון ה-Yoto שלכם, נכנסים דרכו ובוחרים סיסמה חדשה.</p>
          <a className="btn primary small" href="/api/yoto/recover"><Ico n="key" />כניסה עם חשבון ה-Yoto</a>
          <p style={{ margin: "10px 0 4px" }}><b>לא חיברתם Yoto, או שאתם בחשבון משפחתי?</b> כתבו את המייל שלכם, ונשלח לכם קישור לבחירת סיסמה חדשה.</p>
          {helpSent ? <p className="okbox" role="status" style={{ margin: 0 }}><Ico n="check" />אם המייל רשום אצלנו, שלחנו אליו קישור לבחירת סיסמה חדשה. כדאי לבדוק גם בתיקיית הספאם.</p> : (
            <div className="row" style={{ gap: 6 }}>
              <input type="email" dir="ltr" placeholder="המייל שלכם" aria-label="המייל שלכם" value={helpMail || email} onChange={(e) => setHelpMail(e.target.value)} style={{ flex: 1 }} />
              <button type="button" className="btn ghost small" onClick={async () => { await fetch("/api/auth/reset-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: helpMail || email }) }).catch(() => {}); setHelpSent(true); }}>לבקש קישור</button>
            </div>)}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 10 }}>{mode === "signup" ? "אחרי ההרשמה נציע לחבר את חשבון ה-Yoto שלכם, כדי שהכרטיסים יגיעו ישר לנגן. אפשר גם לדלג ולחבר אחר כך." : "כל הכרטיסים שתיצרו נשמרים במשתמש שלכם."}</p>
      {mode === "signup" && <p className="muted small" style={{ marginTop: 4 }}>בהרשמה אתם מסכימים ל<a href="/terms" target="_blank">תנאי השימוש</a> ול<a href="/privacy" target="_blank">מדיניות הפרטיות</a>.</p>}
    </form>
  );
}
