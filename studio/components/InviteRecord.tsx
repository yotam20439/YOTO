"use client";
import { useRef, useState } from "react";
import Recorder from "./Recorder";
import { Px } from "./Doodles";
import Ico from "./Ico";

/** Record (or pick a file) and send it to the parent who sent the link. */
export default function InviteRecord({ token, name, note, direct }: { token: string; name: string; note: string; direct: boolean }) {
  const [from, setFrom] = useState("");
  const [sent, setSent] = useState<string[]>([]);
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const pick = useRef<HTMLInputElement>(null);

  async function send(f: File, title: string) {
    setErr(""); setPct(0);
    try {
      let pathname = "", size = f.size;
      if (direct) {
        const r = await fetch(`/api/invites/${token}/file`, { method: "POST", body: f });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "השליחה נכשלה");
        pathname = d.pathname;
      } else {
        const { upload } = await import("@vercel/blob/client");
        const safe = f.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-80);
        const b = await upload(`inv/${token}/${safe}`, f, { access: "private", handleUploadUrl: "/api/uploads", multipart: f.size > 20 * 1024 * 1024, contentType: f.type || "audio/wav",
          onUploadProgress: (p) => setPct(p.percentage) });
        pathname = b.pathname;
      }
      const r = await fetch(`/api/invites/${token}/done`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pathname, title, from, size }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "השליחה נכשלה");
      setSent((s) => [...s, title]);
    } catch (e: any) {
      setErr(e?.message || "השליחה נכשלה. נסו שוב.");
      throw e;
    } finally { setPct(null); }
  }
  const titleOf = (f: File) => f.name.replace(/\.[a-z0-9]{2,4}$/i, "").trim() || "הקלטה";

  return (
    <>
      <div className="hero" style={{ paddingTop: 0 }}>
        <Px name="notes" size={56} />
        <h1>{name ? `${name} ביקש/ה שתקליטו משהו לילדים 💛` : "בקשה להקליט משהו לילדים 💛"}</h1>
        <p className="muted">סיפור, שיר לפני השינה, ברכה או זיכרון מהילדות. ההקלטה תגיע ישר אליהם, והם יוסיפו אותה לכרטיס בנגן של הילדים.</p>
        {note && <p className="note" translate="no">“{note}”</p>}
      </div>
      <div className="panel">
        <label style={{ marginTop: 0 }}>איך לחתום על ההקלטה?</label>
        <input type="text" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="למשל: סבתא רחל" maxLength={40} />
        <label><Ico n="mic" />מקליטים</label>
        <p className="muted small" style={{ margin: "0 0 6px" }}>לוחצים על הכפתור, מאשרים גישה למיקרופון, ומדברים. בסוף לוחצים "סיום", נותנים שם להקלטה ושולחים. אפשר להקליט עד 30 דקות.</p>
        <Recorder useLabel="📨 לשלוח" namePlaceholder="שם להקלטה, למשל: הסיפור על הכלב של סבא" onFile={(f) => send(f, titleOf(f))} />
        <p className="muted small" style={{ marginTop: 10 }}>יש לכם כבר קובץ שמע? <button className="linkbtn" onClick={() => pick.current?.click()}>לבחור קובץ</button></p>
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) send(f, titleOf(f)).catch(() => {}); }} />
        {pct !== null && <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${pct}%` }} /></div>}
        {err && <div className="err">{err}</div>}
        {sent.length > 0 && (
          <div className="okbox" style={{ marginTop: 12 }}>
            <b><Ico n="check" />נשלח! תודה רבה 💛</b>
            <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>{sent.map((t, i) => <li key={i} translate="no">{t}</li>)}</ul>
            <p className="small" style={{ margin: "6px 0 0" }}>רוצים להקליט עוד? אפשר, באותו מקום.</p>
          </div>
        )}
      </div>
      <p className="muted small" style={{ textAlign: "center" }}><Ico n="lock" />ההקלטה נשמרת באחסון פרטי, ורק מי ששלח לכם את הקישור יכול לשמוע אותה. אם לא ישתמשו בה, היא נמחקת אחרי 30 יום.</p>
    </>
  );
}
