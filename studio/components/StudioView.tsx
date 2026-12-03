"use client";
import { useEffect, useMemo, useState } from "react";
import { AGES } from "@/lib/ages";
import { TAGS } from "@/lib/tags";
import { splitScript } from "@/lib/script";
import Loader from "./Loader";

type Part = { title: string; text: string };
type Orig = { id: string; title: string; about: string; ages: string[]; tags: string[]; voice: string; model: string; status: string; error: string | null; chars: number; entry: string | null;
  segments: Part[]; tracks: { n: number; title: string; duration: number; v: string }[]; at: string };
type Data = { ready: boolean; voices: { id: string; name: string }[]; models: string[]; cap: number; used: number; account: { used: number; limit: number; resetsAt: number } | null; originals: Orig[] };

const STATUS: Record<string, string> = { draft: "ממתין", queued: "בתור להקראה", generating: "מקריאים…", ready: "מוכן להאזנה", published: "בספרייה", error: "נעצר" };
const mins = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const post = async (url: string, body: any) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "נכשל");
  return d;
};

/** 🎙️ The site's own productions: a script, read aloud by ElevenLabs, listened to, fixed, and published to the library. */
export default function StudioView() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const load = () => fetch("/api/admin/studio").then((r) => r.json()).then(setD).catch(() => setErr("לא הצלחתי לטעון את הסטודיו"));
  useEffect(() => { load(); }, []);
  const busy = d?.originals.some((o) => ["queued", "generating", "draft"].includes(o.status));
  useEffect(() => { if (!busy) return; const t = setInterval(load, 5000); return () => clearInterval(t); }, [busy]);
  if (!d) return <Loader />;
  const left = d.cap - d.used;
  return (
    <div className="wrap admin studio" style={{ maxWidth: 820 }}>
      <h1>🎙️ הפקות מקור</h1>
      <p className="muted small">כותבים תסריט, ElevenLabs מקריאים אותו, מאזינים, מתקנים חלק שיצא לא טוב, ומפרסמים לספרייה ככרטיס מוכן. רק את/ה רואה את העמוד הזה. <a href="/admin">← לאדמין</a></p>
      {!d.ready ? <><Setup /><ImportOne onDone={load} /></> : (
        <>
          <div className="panel">
            <p style={{ margin: 0 }}>{`החודש הוקראו ${d.used.toLocaleString()} תווים מתוך התקרה שלנו, ${d.cap.toLocaleString()}.`}{d.account && d.account.limit > 0 && <span className="muted">{` ב-ElevenLabs נשארו ${(d.account.limit - d.account.used).toLocaleString()} קרדיטים${d.account.resetsAt ? `, ומתחדשים ב-${new Date(d.account.resetsAt).toLocaleDateString("he-IL")}` : ""}.`}</span>}</p>
            <p className="muted small" style={{ margin: "4px 0 0" }}>התקרה שומרת שטעות לא תגמור את הקרדיטים. אפשר לשנות אותה ב-Vercel, במשתנה ELEVENLABS_MONTHLY_CHARS.</p>
          </div>
          <ImportOne onDone={load} />
          <NewOne d={d} left={left} onDone={load} />
        </>
      )}
      {err && <div className="err">{err}</div>}
      {d.originals.map((o) => <OneOrig key={o.id} o={o} voices={d.voices} onChange={load} />)}
    </div>
  );
}

function Setup() {
  return (
    <div className="panel">
      <h3>חיבור ל-ElevenLabs</h3>
      <ol className="small">
        <li>ב-ElevenLabs: Developers ← API Keys ← Create API Key. מספיקות ההרשאות Text to Speech ו-User (קריאה בלבד).</li>
        <li>ב-Vercel, בפרויקט yoto-studio: Settings ← Environment Variables ← מוסיפים <b dir="ltr">ELEVENLABS_API_KEY</b> עם המפתח. את המפתח לא שולחים לאף אחד, גם לא בצ׳אט.</li>
        <li>לא חובה: <b dir="ltr">ELEVENLABS_MONTHLY_CHARS</b> קובע תקרה חודשית בתווים. בלי זה התקרה היא 8,000.</li>
        <li>פריסה מחדש (Redeploy), ורענון של העמוד הזה.</li>
      </ol>
      <p className="muted small">רק התסריט שכתבת נשלח ל-ElevenLabs. שום מידע על המשתמשים לא נשלח אליהם.</p>
    </div>
  );
}

function NewOne({ d, left, onDone }: { d: Data; left: number; onDone: () => void }) {
  const [f, setF] = useState({ title: "", about: "", voice: d.voices[0]?.id || "", model: d.models[0], script: "", ages: [] as string[], tags: ["sleep"] as string[] });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const parts = useMemo(() => splitScript(f.script), [f.script]);
  const chars = parts.reduce((a, p) => a + p.text.length, 0);
  const toggle = (k: "ages" | "tags", v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  async function go() {
    if (!confirm(`להקריא ${parts.length} חלקים, ${chars.toLocaleString()} תווים? זה ישתמש בערך ב-${chars.toLocaleString()} קרדיטים.`)) return;
    setBusy(true); setMsg("");
    try { await post("/api/admin/studio", f); setF({ ...f, title: "", about: "", script: "" }); onDone(); setMsg("✅ ההקראה התחילה. נשלח התראה כשהיא מוכנה."); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div className="panel">
      <h3>הפקה חדשה</h3>
      <label>שם הכרטיס</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="למשל: לילה טוב – חוף הים" maxLength={80} />
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} placeholder="למשל: מדיטציית שינה של 7 דקות לגילאי 3-9" maxLength={200} />
      <div className="row" style={{ gap: 10 }}>
        <div style={{ flex: 2, minWidth: 180 }}><label>קול</label>
          <select value={f.voice} onChange={(e) => setF({ ...f, voice: e.target.value })}>{d.voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div style={{ flex: 1, minWidth: 140 }}><label>מודל</label>
          <select value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} dir="ltr">{d.models.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
      </div>
      <label>גילים</label>
      <div className="agesedit" style={{ justifyContent: "flex-start" }}>{AGES.map((a) => <button key={a.id} type="button" className={`agechip${f.ages.includes(a.id) ? " on" : ""}`} onClick={() => toggle("ages", a.id)}>{a.short}</button>)}</div>
      <label>נושאים</label>
      <div className="agesedit" style={{ justifyContent: "flex-start" }}>{TAGS.map((t) => <button key={t.id} type="button" className={`agechip${f.tags.includes(t.id) ? " on" : ""}`} onClick={() => toggle("tags", t.id)}>{t.label}</button>)}</div>
      <label>התסריט</label>
      <p className="muted small" style={{ margin: "0 0 6px" }}>שורה של <b dir="ltr">---</b> מתחילה חלק חדש (כל חלק הוא רצועה בכרטיס). שורה שמתחילה ב-<b dir="ltr">##</b> נותנת לחלק שם. שורות שמתחילות ב-🎵 לא מוקראות. תגיות כמו <span dir="ltr">[softly]</span> נשארות, והן מכוונות את הטון.</p>
      <textarea value={f.script} onChange={(e) => setF({ ...f, script: e.target.value })} style={{ minHeight: 260 }} placeholder={"## התמקמות ונשימה\n[softly] לילה טוב...\n\n---\n\n## המסע\n..."} />
      {parts.length > 0 && <p className="small" style={{ margin: "6px 0 0" }}>{`${parts.length === 1 ? "חלק אחד" : `${parts.length} חלקים`} · ${chars.toLocaleString()} תווים: `}{parts.map((p, i) => <span key={i} className="pill" style={{ marginInlineEnd: 4 }} translate="no">{`${p.title} (${p.text.length.toLocaleString()})`}</span>)}</p>}
      {chars > left && <div className="err">{`התסריט ארוך ממה שנשאר החודש בתקרה שלנו (${Math.max(0, left).toLocaleString()} תווים).`}</div>}
      {msg && <div className={msg.startsWith("✅") ? "okbox" : "err"}>{msg}</div>}
      <button className="btn primary" style={{ marginTop: 12 }} disabled={busy || !f.title.trim() || !parts.length || chars > left} onClick={go}>{busy ? <span className="spin" /> : `🎙️ להקריא (${chars.toLocaleString()} תווים)`}</button>
    </div>
  );
}

function OneOrig({ o, voices, onChange }: { o: Orig; voices: { id: string; name: string }[]; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [text, setText] = useState("");
  async function act(key: string, body: any, okMsg = "") {
    setBusy(key); setMsg("");
    let ok = false;
    try { await post(`/api/admin/studio/${o.id}`, body); ok = true; if (okMsg) setMsg(okMsg); onChange(); }
    catch (e: any) { setMsg(e.message); }
    setBusy(null);
    return ok;
  }
  async function del() {
    if (!confirm(`למחוק את "${o.title}" ואת ההקראות שלו?${o.entry ? " הכרטיס יירד גם מהספרייה." : ""}`)) return;
    await fetch(`/api/admin/studio/${o.id}`, { method: "DELETE" }); onChange();
  }
  const total = o.tracks.reduce((a, t) => a + t.duration, 0);
  const voice = voices.find((v) => v.id === o.voice)?.name || o.voice;
  const complete = o.tracks.length >= o.segments.length;
  return (
    <div className="panel orig">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <h3 style={{ margin: 0 }} translate="no">{o.title}</h3>
        <span className={`pill ${o.status === "error" ? "bad" : o.status === "published" ? "ok" : "wait"}`}>{STATUS[o.status] || o.status}{["queued", "generating"].includes(o.status) ? ` ${o.tracks.length}/${o.segments.length}` : ""}</span>
      </div>
      <p className="muted small" style={{ margin: "4px 0 8px" }}>{`${o.chars.toLocaleString()} תווים${total ? ` · ${mins(total)} דקות` : ""} · ${voice}`}</p>
      <p className="muted small" dir="ltr" style={{ margin: "-6px 0 8px", textAlign: "end" }}>{o.model}</p>
      {o.error && <div className="err small">{o.error}</div>}
      <ol className="parts">
        {o.segments.map((s, i) => {
          const t = o.tracks[i];
          return (
            <li key={i}>
              <div className="row" style={{ gap: 8, alignItems: "center" }}>
                <b className="small" translate="no" style={{ flex: 1, minWidth: 120 }}>{s.title}</b>
                {t ? <audio controls preload="none" src={`/api/admin/studio/${o.id}/audio/${i}?v=${t.v}`} style={{ height: 34, maxWidth: 260 }} /> : <span className="muted small">{o.status === "generating" && i === o.tracks.length ? "מקריאים…" : "עוד לא הוקרא"}</span>}
                {t && o.voice !== "imported" && <button className="linkbtn small" onClick={() => { setEdit(edit === i ? null : i); setText(s.text); }}>{edit === i ? "סגירה" : "✏️ תיקון"}</button>}
              </div>
              {edit === i && (
                <div style={{ marginTop: 6 }}>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 140 }} />
                  <p className="muted small" style={{ margin: "4px 0" }}>מילה יצאה לא נכון? אפשר להוסיף לה ניקוד, או לכתוב אותה אחרת.</p>
                  <button className="btn primary small" disabled={!!busy} onClick={() => act(`redo${i}`, { action: "redo", idx: i, text }, "✅ החלק הוקרא מחדש").then((ok) => ok && setEdit(null))}>
                    {busy === `redo${i}` ? <span className="spin" /> : `🔄 להקריא שוב את החלק הזה (${text.length.toLocaleString()} תווים)`}</button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {msg && <div className={msg.startsWith("✅") ? "okbox small" : "err small"}>{msg}</div>}
      <div className="row" style={{ gap: 8, marginTop: 10 }}>
        {complete && <button className="btn primary" disabled={!!busy} onClick={() => act("pub", { action: "publish" }, o.entry ? "✅ הכרטיס בספרייה עודכן" : "✅ פורסם בספרייה, מסומן כהפקה שלנו")}>{busy === "pub" ? <span className="spin" /> : o.entry ? "🔁 לעדכן בספרייה" : "📚 לפרסם בספרייה"}</button>}
        {o.entry && <a className="btn ghost" href={`/c/${o.entry}`}>לכרטיס בספרייה</a>}
        {(o.status === "error" || (!complete && o.status !== "generating" && o.status !== "queued")) && <button className="btn ghost" disabled={!!busy} onClick={() => act("res", { action: "resume" })}>▶️ להמשיך להקריא</button>}
        <button className="btn ghost" onClick={del}>🗑 מחיקה</button>
      </div>
    </div>
  );
}

/** A file finished in ElevenLabs (voice + music + waves): paste its link, and it goes straight to the library. */
function ImportOne({ onDone }: { onDone: () => void }) {
  const qs = typeof window !== "undefined" ? new URLSearchParams(location.search) : null;
  const [f, setF] = useState({ url: qs?.get("import") || "", title: qs?.get("title") || "", trackTitle: qs?.get("track") || "", about: qs?.get("about") || "", theme: qs?.get("theme") || "sunset",
    ages: (qs?.get("ages") || "").split(",").filter(Boolean), tags: (qs?.get("tags") || "sleep").split(",").filter(Boolean) });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; entry?: string } | null>(null);
  const toggle = (k: "ages" | "tags", v: string) => setF({ ...f, [k]: f[k].includes(v) ? f[k].filter((x) => x !== v) : [...f[k], v] });
  // opened from a ready-made link: go straight to this panel
  useEffect(() => { if (qs?.get("import")) document.getElementById("import")?.scrollIntoView({ behavior: "smooth", block: "start" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  async function go() {
    setBusy(true); setMsg(null);
    try {
      const d = await post("/api/admin/studio/import", f);
      setMsg({ ok: true, text: `✅ הכרטיס בספרייה (${mins(d.duration)} דקות).`, entry: d.entry });
      onDone();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  }
  return (
    <div className="panel" id="import" style={qs?.get("import") ? { outline: "3px solid var(--accent, #ff5a8a)" } : undefined}>
      <h3>ייבוא פרק מוכן מ-ElevenLabs</h3>
      <p className="muted small" style={{ margin: "0 0 6px" }}>לפרק שכבר הורכב שם, עם מוזיקה ורעשי רקע. מדביקים את קישור ההורדה של הקובץ, והשרת מוריד אותו, שומר אותו ומפרסם אותו בספרייה כהפקה שלנו.</p>
      <label>קישור לקובץ</label><input type="text" dir="ltr" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://elevenlabsusercontent.com/…/content.mp3?…" />
      {/^https:\/\//.test(f.url.trim()) && <>
        <label>🎧 האזנה לפני הפרסום</label>
        <audio controls preload="metadata" src={f.url.trim()} style={{ width: "100%" }} />
      </>}
      <label>שם הכרטיס</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} />
      <label>שם הרצועה</label><input type="text" value={f.trackTitle} onChange={(e) => setF({ ...f, trackTitle: e.target.value })} maxLength={80} placeholder="אם ריק, כמו שם הכרטיס" />
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={200} />
      <label>גילים</label>
      <div className="agesedit" style={{ justifyContent: "flex-start" }}>{AGES.map((a) => <button key={a.id} type="button" className={`agechip${f.ages.includes(a.id) ? " on" : ""}`} onClick={() => toggle("ages", a.id)}>{a.short}</button>)}</div>
      <label>נושאים</label>
      <div className="agesedit" style={{ justifyContent: "flex-start" }}>{TAGS.map((t) => <button key={t.id} type="button" className={`agechip${f.tags.includes(t.id) ? " on" : ""}`} onClick={() => toggle("tags", t.id)}>{t.label}</button>)}</div>
      {msg && <div className={msg.ok ? "okbox" : "err"}>{msg.text} {msg.entry && <a href={`/c/${msg.entry}`}><b>לכרטיס ←</b></a>}</div>}
      <button className="btn primary" style={{ marginTop: 12 }} disabled={busy || !f.url.trim() || !f.title.trim()} onClick={go}>{busy ? <span className="spin" /> : "📥 לייבא ולפרסם בספרייה"}</button>
    </div>
  );
}
