"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Glide from "./Glide";
import { AGES } from "@/lib/ages";
import { TAGS } from "@/lib/tags";
import { splitScript } from "@/lib/script";
import Loader from "./Loader";
import Ico from "./Ico";
import { ask } from "./Dialog";

type Part = { title: string; text: string };
type Orig = { id: string; title: string; about: string; ages: string[]; tags: string[]; theme: string | null; voice: string; model: string; status: string; error: string | null; chars: number; entry: string | null;
  segments: Part[]; tracks: { n: number; title: string; duration: number; v: string }[]; mixed: { duration: number; v: string } | null; character: string | null; series: string | null; ep: number | null; publishAt: number | null; at: string };
type Mix = { intro: number; wavesIntro: number; outroWaves: number; tail: number; musicVol: number; wavesVol: number; gap: number };
type Char = { id: string; name: string; voice: string; model: string; opening: string; closing: string; music_bed: string | null; waves_bed: string | null; mix: Mix; icon: string | null; has_photo: boolean };
type Bed = { id: string; name: string; kind: "music" | "waves"; bytes: number; duration: number };
type Series = { id: string; title: string; about: string; ages: string[] | null; tags: string[] | null; theme: string | null; character_id: string | null; entry_id: string | null; has_photo: boolean; published: number; waiting: number; followers: number };
type Data = { ready: boolean; voices: { id: string; name: string }[]; models: string[]; cap: number; used: number; account: { used: number; limit: number; left: number; resetsAt: number } | null;
  mixDefaults: Mix; direct: boolean; characters: Char[]; beds: Bed[]; series: Series[]; originals: Orig[] };

const STATUS: Record<string, string> = { draft: "ממתין", queued: "בתור להקראה", generating: "מקריאים…", mixing: "מרכיבים עם הרקע…", ready: "מוכן להאזנה", scheduled: "מתוזמן", published: "בספרייה", error: "נעצר" };
const THEMES = ["sunset", "night", "sea", "sky", "stories", "space", "meadow", "forest", "rainbow", "candy", "confetti", "morning"];
const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const when = (t: number) => new Date(t).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem", weekday: "short", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const toLocal = (t: number | null) => { if (!t) return ""; const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fromLocal = (v: string) => (v ? new Date(v).getTime() : null);
const post = async (url: string, body: any) => {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "נכשל");
  return d;
};

/** An audio file from the device → a stored path: small files straight to the server, big ones to storage from the browser. */
async function uploadAudio(f: File, direct: boolean): Promise<string> {
  if (direct || f.size < 4 * 1024 * 1024) {
    const r = await fetch("/api/admin/studio/file", { method: "POST", body: f });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "ההעלאה נכשלה");
    return d.path;
  }
  const { uploadFile } = await import("@/lib/upload-client");
  const safe = f.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-60);
  const b = await uploadFile(`studio/uploads/${safe}`, f, { contentType: f.type || "audio/mpeg" });
  return b.pathname;
}
/** A picture → a JPEG of at most 900px, as base64 (for covers). */
async function pictureB64(f: File): Promise<string> {
  const img = await createImageBitmap(f);
  const k = Math.min(1, 900 / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.86).split(",")[1];
}

function Chips({ all, on, set }: { all: readonly { id: string; label?: string; short?: string }[]; on: string[]; set: (v: string[]) => void }) {
  return <div className="agesedit" style={{ justifyContent: "flex-start" }}>{all.map((a) => <button key={a.id} type="button" className={`agechip${on.includes(a.id) ? " on" : ""}`} onClick={() => set(on.includes(a.id) ? on.filter((x) => x !== a.id) : [...on, a.id])}>{a.short || a.label}</button>)}</div>;
}

/** 🎙️ The site's own productions: characters, backgrounds, series, episodes, published or scheduled. */
export default function StudioView() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const qs = typeof window !== "undefined" ? new URLSearchParams(location.search) : null;
  const [tab, setTab] = useState<string>(qs?.get("import") ? "import" : "new");
  const load = () => fetch("/api/admin/studio").then((r) => r.json()).then((x) => { if (x.error) setErr(x.error); else setD(x); }).catch(() => setErr("לא הצלחתי לטעון את הסטודיו"));
  useEffect(() => { load(); }, []);
  const busy = d?.originals.some((o) => ["queued", "generating", "draft", "mixing"].includes(o.status));
  useEffect(() => { if (!busy) return; const t = setInterval(load, 5000); return () => clearInterval(t); }, [busy]);
  if (!d) return err ? <div className="wrap"><div className="err" role="alert">{err}</div></div> : <Loader />;
  const left = Math.min(d.cap - d.used, d.account?.limit ? d.account.left - 200 : Infinity);
  const tabs: [string, string][] = [["new", "🎙️ הפקה חדשה"], ["import", "📥 ייבוא קובץ"], ["series", `📚 סדרות (${d.series.length})`], ["chars", `🎭 דמויות (${d.characters.length})`], ["beds", `🎵 רקעים (${d.beds.length})`]];
  return (
    <div className="wrap admin studio" style={{ maxWidth: 840 }}>
      <h1><Ico n="mic" />הפקות מקור</h1>
      <p className="muted small">כותבים תסריט, ElevenLabs מקריאים אותו, השרת מרכיב אותו עם המוזיקה והגלים של הדמות, ומפרסמים לספרייה: ככרטיס, או כפרק בסדרה שמגיע לבד לכל מי שהוסיף אותה. <a href="/admin">← לאדמין</a></p>
      <div className="panel">
        {d.account && d.account.limit > 0
          ? <p style={{ margin: 0 }}><b>{`ב-ElevenLabs נשארו ${d.account.left.toLocaleString()} קרדיטים`}</b>{`${d.account.resetsAt ? `, ומתחדשים ב-${new Date(d.account.resetsAt).toLocaleDateString("he-IL")}` : ""}. זה כולל גם מה שנעשה ישירות באתר שלהם.`}</p>
          : <p style={{ margin: 0 }}>{d.ready ? "לא הצלחתי לקרוא כמה קרדיטים נשארו ב-ElevenLabs." : "עוד אין מפתח ל-ElevenLabs (ראו למטה). ייבוא קבצים עובד גם בלעדיו."}</p>}
        <p className="muted small" style={{ margin: "4px 0 0" }}>{`הקראה עולה בערך קרדיט לכל תו. החודש הוקראו כאן ${d.used.toLocaleString()} תווים, מתוך התקרה שלנו: ${d.cap.toLocaleString()} (ELEVENLABS_MONTHLY_CHARS ב-Vercel). ההרכבה עם הרקע נעשית אצלנו, ולא עולה קרדיטים.`}</p>
      </div>
      <div className="sorts" role="tablist" style={{ margin: "10px 0" }}><Glide />{tabs.map(([k, l]) => <button key={k} className={`chipbtn${tab === k ? " on" : ""}`} onClick={() => setTab(k)}>{l}</button>)}</div>
      {tab === "new" && (d.ready ? <NewOne d={d} left={left} onDone={load} /> : <Setup />)}
      {tab === "import" && <ImportOne d={d} onDone={load} />}
      {tab === "series" && <SeriesPanel d={d} onDone={load} />}
      {tab === "chars" && <CharsPanel d={d} onDone={load} />}
      {tab === "beds" && <BedsPanel d={d} onDone={load} />}
      {err && <div className="err" role="alert">{err}</div>}
      <h2 style={{ marginTop: 22 }}>ההפקות</h2>
      {!d.originals.length && <p className="muted small">עוד אין הפקות.</p>}
      {d.originals.map((o) => <OneOrig key={o.id} o={o} d={d} onChange={load} />)}
    </div>
  );
}

function Setup() {
  return (
    <div className="panel">
      <h3>חיבור ל-ElevenLabs</h3>
      <ol className="small">
        <li>ב-ElevenLabs: Developers ← API Keys ← Create API Key. מספיקות ההרשאות Text to Speech ו-User (קריאה בלבד).</li>
        <li>ב-Vercel, בפרויקט: Settings ← Environment Variables ← מוסיפים <b dir="ltr">ELEVENLABS_API_KEY</b>. את המפתח לא שולחים לאף אחד.</li>
        <li>פריסה מחדש (Redeploy), ורענון של העמוד הזה.</li>
      </ol>
      <p className="muted small">רק התסריט שכתבת נשלח ל-ElevenLabs. שום מידע על המשתמשים לא נשלח אליהם.</p>
    </div>
  );
}

function NewOne({ d, left, onDone }: { d: Data; left: number; onDone: () => void }) {
  const [f, setF] = useState({ title: "", about: "", voice: d.voices[0]?.id || "", model: d.models[0], script: "", ages: [] as string[], tags: ["sleep"] as string[], character_id: "", series_id: "", when: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const ch = d.characters.find((c) => c.id === f.character_id);
  const parts = useMemo(() => splitScript([ch?.opening, f.script, ch?.closing].filter((x) => String(x || "").trim()).join("\n\n---\n\n")), [f.script, ch]);
  const chars = parts.reduce((a, p) => a + p.text.length, 0);
  function pickSeries(id: string) {
    const s = d.series.find((x) => x.id === id);
    setF({ ...f, series_id: id, character_id: s?.character_id || f.character_id, ages: s?.ages?.length ? s.ages : f.ages, tags: s?.tags?.length ? s.tags : f.tags });
  }
  async function go() {
    if (!await ask(`להקריא ${parts.length} חלקים, ${chars.toLocaleString()} תווים? זה ישתמש בערך ב-${chars.toLocaleString()} קרדיטים.`)) return;
    setBusy(true); setMsg("");
    try {
      await post("/api/admin/studio", { ...f, publish_at: fromLocal(f.when) });
      setF({ ...f, title: "", about: "", script: "", when: "" }); onDone();
      setMsg(`✅ ההקראה התחילה.${ch?.music_bed || ch?.waves_bed || f.series_id ? " בסוף השרת ירכיב אותה עם הרקע." : ""} נשלח התראה כשהיא מוכנה.`);
    } catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div className="panel">
      <h3>הפקה חדשה</h3>
      <div className="row" style={{ gap: 10 }}>
        <div style={{ flex: 1, minWidth: 160 }}><label>דמות</label>
          <select value={f.character_id} onChange={(e) => setF({ ...f, character_id: e.target.value })}><option value="">בלי דמות</option>{d.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <div style={{ flex: 1, minWidth: 160 }}><label>סדרה</label>
          <select value={f.series_id} onChange={(e) => pickSeries(e.target.value)}><option value="">כרטיס בודד</option>{d.series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></div>
      </div>
      <label>{f.series_id ? "שם הפרק" : "שם הכרטיס"}</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={f.series_id ? "למשל: נשימה של כוכבים" : "למשל: לילה טוב – חוף הים"} maxLength={80} />
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={200} />
      {!ch && <div className="row" style={{ gap: 10 }}>
        <div style={{ flex: 2, minWidth: 180 }}><label>קול</label><select value={f.voice} onChange={(e) => setF({ ...f, voice: e.target.value })}>{d.voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
        <div style={{ flex: 1, minWidth: 140 }}><label>מודל</label><select value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} dir="ltr">{d.models.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
      </div>}
      {ch && <p className="muted small" style={{ margin: "8px 0 0" }}>{`הקול, המודל, משפט הפתיחה, משפט הסיום והרקע מגיעים מהדמות "${ch.name}".`}</p>}
      {!f.series_id && <><label>גילים</label><Chips all={AGES} on={f.ages} set={(v) => setF({ ...f, ages: v })} /><label>נושאים</label><Chips all={TAGS} on={f.tags} set={(v) => setF({ ...f, tags: v })} /></>}
      <label>{ch ? "גוף הפרק (בין הפתיחה לסיום)" : "התסריט"}</label>
      <p className="muted small" style={{ margin: "0 0 6px" }}>שורה של <b dir="ltr">---</b> מתחילה חלק חדש. שורה שמתחילה ב-<b dir="ltr">##</b> נותנת לחלק שם. שורות שמתחילות ב-🎵 לא מוקראות. תגיות כמו <span dir="ltr">[softly]</span> מכוונות את הטון.</p>
      <textarea value={f.script} onChange={(e) => setF({ ...f, script: e.target.value })} style={{ minHeight: 240 }} placeholder={"[softly] ...\n\n---\n\n## הנשימה\n..."} />
      {parts.length > 0 && <p className="small" style={{ margin: "6px 0 0" }}>{`${parts.length === 1 ? "חלק אחד" : `${parts.length} חלקים`} · ${chars.toLocaleString()} תווים ≈ ${chars.toLocaleString()} קרדיטים`}</p>}
      {chars > left && <div className="err" role="alert">{`זה יותר ממה שאפשר להוציא עכשיו (${Math.max(0, Math.floor(left)).toLocaleString()} קרדיטים, עם מרווח ביטחון). אפשר לקצר, או לחכות לחידוש.`}</div>}
      <label>מתי לפרסם <span className="muted small">(לא חובה)</span></label>
      <input type="datetime-local" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} />
      <p className="muted small" style={{ margin: "4px 0 0" }}>{f.when ? "כשההפקה תהיה מוכנה, היא תעלה לבד בזמן הזה." : "בלי תאריך: מאזינים ומפרסמים בלחיצה."}</p>
      {msg && <div className={msg.startsWith("✅") ? "okbox" : "err"}>{msg}</div>}
      <button className="btn primary" style={{ marginTop: 12 }} disabled={busy || !f.title.trim() || !parts.length || chars > left} onClick={go}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="mic" />{`להקריא (${chars.toLocaleString()} תווים)`}</>}</button>
    </div>
  );
}

/** A file finished elsewhere: by its ElevenLabs link or from the device, as a card or as a series episode. */
function ImportOne({ d, onDone }: { d: Data; onDone: () => void }) {
  const qs = typeof window !== "undefined" ? new URLSearchParams(location.search) : null;
  const [f, setF] = useState({ url: qs?.get("import") || "", path: "", fileName: "", title: qs?.get("title") || "", trackTitle: qs?.get("track") || "", about: qs?.get("about") || "", theme: qs?.get("theme") || "sunset",
    ages: (qs?.get("ages") || "").split(",").filter(Boolean), tags: (qs?.get("tags") || "sleep").split(",").filter(Boolean), series_id: "", character_id: "", when: "" });
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; entry?: string } | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { if (qs?.get("import")) document.getElementById("import")?.scrollIntoView({ behavior: "smooth", block: "start" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  async function file(fl: File) {
    setUp(true); setMsg(null);
    try { const path = await uploadAudio(fl, d.direct); setF({ ...f, path, url: "", fileName: fl.name }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setUp(false);
  }
  async function go() {
    setBusy(true); setMsg(null);
    try {
      const r = await post("/api/admin/studio/import", { ...f, url: f.path ? undefined : f.url, path: f.path || undefined, publish_at: fromLocal(f.when) });
      setMsg({ ok: true, text: r.scheduled ? `✅ נשמר, ויעלה ב-${when(r.scheduled)}.` : `✅ ${f.series_id ? "הפרק נוסף לסדרה" : "הכרטיס בספרייה"} (${mins(r.duration)} דקות).`, entry: r.entry || undefined });
      onDone();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); }
    setBusy(false);
  }
  const src = f.path ? null : /^https:\/\//.test(f.url.trim()) ? f.url.trim() : null;
  return (
    <div className="panel" id="import" style={qs?.get("import") ? { outline: "3px solid #ff5a8a" } : undefined}>
      <h3>ייבוא פרק מוכן</h3>
      <p className="muted small" style={{ margin: "0 0 6px" }}>לפרק שכבר הורכב, למשל ב-ElevenLabs עם מוזיקה ורעשי רקע. מדביקים קישור הורדה, או מעלים קובץ MP3 מהמכשיר.</p>
      <label>קישור לקובץ</label><input type="text" dir="ltr" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value, path: "", fileName: "" })} placeholder="https://elevenlabsusercontent.com/…/content.mp3?…" />
      <p className="small" style={{ margin: "6px 0 0" }}>{f.fileName ? <><Ico n="folder" />{`${f.fileName} הועלה. `}</> : "או: "}<button className="linkbtn" onClick={() => pick.current?.click()} disabled={up}>{up ? "מעלים…" : <><Ico n="folder" />{"להעלות קובץ מהמכשיר"}</>}</button></p>
      <input ref={pick} type="file" accept="audio/mpeg,.mp3" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) file(x); }} />
      {src && <><label><Ico n="headphones" />האזנה לפני הפרסום</label><audio controls preload="metadata" src={src} style={{ width: "100%" }} /></>}
      <div className="row" style={{ gap: 10 }}>
        <div style={{ flex: 1, minWidth: 160 }}><label>סדרה</label><select value={f.series_id} onChange={(e) => setF({ ...f, series_id: e.target.value })}><option value="">כרטיס בודד</option>{d.series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}</select></div>
        <div style={{ flex: 1, minWidth: 160 }}><label>דמות (לאייקון)</label><select value={f.character_id} onChange={(e) => setF({ ...f, character_id: e.target.value })}><option value="">בלי</option>{d.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
      </div>
      <label>{f.series_id ? "שם הפרק" : "שם הכרטיס"}</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={80} />
      {!f.series_id && <><label>שם הרצועה</label><input type="text" value={f.trackTitle} onChange={(e) => setF({ ...f, trackTitle: e.target.value })} maxLength={80} placeholder="אם ריק, כמו שם הכרטיס" /></>}
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={200} />
      {!f.series_id && <><label>גילים</label><Chips all={AGES} on={f.ages} set={(v) => setF({ ...f, ages: v })} /><label>נושאים</label><Chips all={TAGS} on={f.tags} set={(v) => setF({ ...f, tags: v })} />
        <label>רקע לכריכה</label><select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>{THEMES.map((t) => <option key={t} value={t}>{t}</option>)}</select></>}
      <label>מתי לפרסם <span className="muted small">(לא חובה)</span></label><input type="datetime-local" value={f.when} onChange={(e) => setF({ ...f, when: e.target.value })} />
      {msg && <div className={msg.ok ? "okbox" : "err"}>{msg.text} {msg.entry && <a href={`/c/${msg.entry}`}><b>לכרטיס ←</b></a>}</div>}
      <button className="btn primary" style={{ marginTop: 12 }} disabled={busy || up || (!f.url.trim() && !f.path) || !f.title.trim()} onClick={go}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : f.when ? <><Ico n="calendar" />{"לשמור ולתזמן"}</> : <><Ico n="download" />{"לייבא ולפרסם"}</>}</button>
    </div>
  );
}

function SeriesPanel({ d, onDone }: { d: Data; onDone: () => void }) {
  const blank = { id: "", title: "", about: "", ages: [] as string[], tags: ["sleep"] as string[], theme: "sunset", character_id: "", photo: "" };
  const [f, setF] = useState<typeof blank | null>(null);
  const [msg, setMsg] = useState("");
  async function save() {
    setMsg("");
    try { await post("/api/admin/studio/series", f); setF(null); onDone(); } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div className="panel">
      <h3>סדרות</h3>
      <p className="muted small" style={{ margin: "0 0 8px" }}>סדרה היא כרטיס אחד בספרייה שמתמלא בפרקים. מי שמוסיף אותה ל-Yoto מקבל כל פרק חדש לבד, מיד כשהוא מתפרסם.</p>
      {d.series.map((s) => (
        <div key={s.id} className="row" style={{ justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px dashed var(--line)" }}>
          <div><b translate="no">{s.title}</b><div className="muted small">{`${s.published} פרקים בספרייה${s.waiting ? ` · ${s.waiting} בהכנה או מתוזמנים` : ""} · ${s.followers} כרטיסים עוקבים`}</div></div>
          <div className="row" style={{ gap: 6 }}>{s.entry_id && s.published > 0 && <a className="btn ghost small" href={`/c/${s.entry_id}`}>לכרטיס</a>}
            <button className="btn ghost small" onClick={() => setF({ id: s.id, title: s.title, about: s.about || "", ages: s.ages || [], tags: s.tags || [], theme: s.theme || "sunset", character_id: s.character_id || "", photo: "" })}><Ico n="pencil" />עריכה</button></div>
        </div>
      ))}
      {!f ? <button className="btn primary" style={{ marginTop: 10 }} onClick={() => setF(blank)}><Ico n="plus" />סדרה חדשה</button> : (
        <div style={{ marginTop: 10 }}>
          <label>שם הסדרה</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="למשל: נומי לפני השינה" maxLength={80} />
          <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} maxLength={200} placeholder="למשל: 5 דקות של נשימה ורוגע עם נומי, צבת-ים קטנה. פרק חדש בכל ערב." />
          <label>דמות</label><select value={f.character_id} onChange={(e) => setF({ ...f, character_id: e.target.value })}><option value="">בלי</option>{d.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <label>גילים</label><Chips all={AGES} on={f.ages} set={(v) => setF({ ...f, ages: v })} />
          <label>נושאים</label><Chips all={TAGS} on={f.tags} set={(v) => setF({ ...f, tags: v })} />
          <label>רקע לכריכה</label><select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>{THEMES.map((t) => <option key={t} value={t}>{t}</option>)}</select>
          <label>תמונה לכריכה <span className="muted small">(לא חובה; בלעדיה, התמונה של הדמות)</span></label>
          <input type="file" accept="image/*" onChange={async (e) => { const x = e.target.files?.[0]; if (x) setF({ ...f, photo: await pictureB64(x) }); }} />
          {f.photo ? <img src={`data:image/jpeg;base64,${f.photo}`} alt="התמונה שנבחרה" style={{ maxWidth: 120, borderRadius: 10, marginTop: 6 }} /> : f.id && d.series.find((s) => s.id === f.id)?.has_photo ? <img src={`/api/admin/studio/series?photo=${f.id}`} alt="תמונת הסדרה" style={{ maxWidth: 120, borderRadius: 10, marginTop: 6 }} /> : null}
          {msg && <div className="err" role="alert">{msg}</div>}
          <div className="row" style={{ gap: 8, marginTop: 12 }}><button className="btn primary" onClick={save} disabled={!f.title.trim()}>שמירה</button><button className="btn ghost" onClick={() => setF(null)}>ביטול</button></div>
        </div>
      )}
    </div>
  );
}

function CharsPanel({ d, onDone }: { d: Data; onDone: () => void }) {
  const blank = { id: "", name: "", voice: d.voices[2]?.id || d.voices[0].id, model: d.models[0], opening: "", closing: "", music_bed: "", waves_bed: "", mix: d.mixDefaults, icon: "", photo: "" };
  const [f, setF] = useState<typeof blank | null>(null);
  const [msg, setMsg] = useState("");
  async function save() {
    setMsg("");
    try { await post("/api/admin/studio/characters", f); setF(null); onDone(); } catch (e: any) { setMsg(e.message); }
  }
  const num = (k: keyof Mix, label: string, step = 1, max = 60) => (
    <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400, marginTop: 6 }}>
      <span style={{ minWidth: 190 }} className="small">{label}</span>
      <input type="number" step={step} min={0} max={max} value={f!.mix[k]} onChange={(e) => setF({ ...f!, mix: { ...f!.mix, [k]: Number(e.target.value) } })} style={{ width: 90 }} />
    </label>
  );
  const beds = (kind: string) => d.beds.filter((b) => b.kind === kind);
  return (
    <div className="panel">
      <h3>דמויות</h3>
      <p className="muted small" style={{ margin: "0 0 8px" }}>דמות שומרת את הקול, המודל, משפט פתיחה ומשפט סיום קבועים, את הרקע (מוזיקה וגלים) ואת התמונה. בכל פרק חדש כותבים רק את האמצע.</p>
      {d.characters.map((c) => (
        <div key={c.id} className="row" style={{ justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px dashed var(--line)" }}>
          <div className="row" style={{ gap: 10 }}>{c.has_photo && <img src={`/api/admin/studio/characters?photo=${c.id}`} alt={`תמונה: ${c.name}`} style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 10 }} />}
            <div><b translate="no">{c.name}</b><div className="muted small">{`${d.voices.find((v) => v.id === c.voice)?.name || c.voice} · ${c.music_bed ? "עם מוזיקה" : "בלי מוזיקה"} · ${c.waves_bed ? "עם גלים" : "בלי גלים"}`}</div></div></div>
          <button className="btn ghost small" onClick={() => setF({ id: c.id, name: c.name, voice: c.voice, model: c.model, opening: c.opening || "", closing: c.closing || "", music_bed: c.music_bed || "", waves_bed: c.waves_bed || "", mix: c.mix, icon: c.icon || "", photo: "" })}><Ico n="pencil" />עריכה</button>
        </div>
      ))}
      {!f ? <button className="btn primary" style={{ marginTop: 10 }} onClick={() => setF(blank)}><Ico n="plus" />דמות חדשה</button> : (
        <div style={{ marginTop: 10 }}>
          <label>שם</label><input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="למשל: נומי" maxLength={40} />
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 2, minWidth: 180 }}><label>קול</label><select value={f.voice} onChange={(e) => setF({ ...f, voice: e.target.value })}>{d.voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}</select></div>
            <div style={{ flex: 1, minWidth: 140 }}><label>מודל</label><select value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} dir="ltr">{d.models.map((m) => <option key={m} value={m}>{m}</option>)}</select></div>
          </div>
          <label>משפט פתיחה קבוע</label><textarea value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} style={{ minHeight: 70 }} placeholder="[softly] שלום... אני נוֹמִי. צָבַת-יָם קטנה." />
          <label>משפט סיום קבוע</label><textarea value={f.closing} onChange={(e) => setF({ ...f, closing: e.target.value })} style={{ minHeight: 70 }} placeholder="[whispers] לילה טוב מהלגונה... לילה טוב... לילה טוב." />
          <div className="row" style={{ gap: 10 }}>
            <div style={{ flex: 1, minWidth: 160 }}><label>מוזיקת רקע</label><select value={f.music_bed} onChange={(e) => setF({ ...f, music_bed: e.target.value })}><option value="">בלי</option>{beds("music").map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
            <div style={{ flex: 1, minWidth: 160 }}><label>גלים / רעשי רקע</label><select value={f.waves_bed} onChange={(e) => setF({ ...f, waves_bed: e.target.value })}><option value="">בלי</option>{beds("waves").map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>
          </div>
          <details style={{ marginTop: 8 }}><summary className="small"><Ico n="sliders" />איך להרכיב את הרקע</summary>
            {num("intro", "שניות של מוזיקה לפני שהדמות מדברת")}
            {num("wavesIntro", "שניות של גלים בפתיחה")}
            {num("outroWaves", "הגלים חוזרים, כמה שניות לפני הסוף")}
            {num("tail", "שניות אחרי שהדמות מסיימת")}
            {num("musicVol", "עוצמת המוזיקה (0 עד 1)", 0.05, 1)}
            {num("wavesVol", "עוצמת הגלים (0 עד 1)", 0.05, 1)}
            {num("gap", "שקט בין החלקים, בשניות", 0.2, 10)}
            <p className="muted small" style={{ margin: "6px 0 0" }}>בזמן שהדמות מדברת, המוזיקה יורדת לבד, ובהפסקות היא עולה קצת.</p>
          </details>
          <label>אייקון לרצועה <span className="muted small">(שם באנגלית, למשל turtle)</span></label><input type="text" dir="ltr" value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} placeholder="turtle" />
          <label>תמונה של הדמות <span className="muted small">(לכריכה)</span></label>
          <input type="file" accept="image/*" onChange={async (e) => { const x = e.target.files?.[0]; if (x) setF({ ...f, photo: await pictureB64(x) }); }} />
          {f.photo ? <img src={`data:image/jpeg;base64,${f.photo}`} alt="התמונה שנבחרה" style={{ maxWidth: 120, borderRadius: 10, marginTop: 6 }} /> : f.id && d.characters.find((c) => c.id === f.id)?.has_photo ? <img src={`/api/admin/studio/characters?photo=${f.id}`} alt="תמונת הדמות" style={{ maxWidth: 120, borderRadius: 10, marginTop: 6 }} /> : null}
          {msg && <div className="err" role="alert">{msg}</div>}
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <button className="btn primary" onClick={save} disabled={!f.name.trim()}>שמירה</button><button className="btn ghost" onClick={() => setF(null)}>ביטול</button>
            {f.id && <button className="btn ghost" onClick={async () => { if (!await ask("למחוק את הדמות? ההפקות שלה נשארות.", { ok: "מחיקה", danger: true })) return; await fetch(`/api/admin/studio/characters?id=${f.id}`, { method: "DELETE" }); setF(null); onDone(); }}><Ico n="trash" />מחיקה</button>}
          </div>
        </div>
      )}
    </div>
  );
}

function BedsPanel({ d, onDone }: { d: Data; onDone: () => void }) {
  const [f, setF] = useState({ name: "", kind: "music", url: "", path: "", fileName: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const pick = useRef<HTMLInputElement>(null);
  async function file(fl: File) {
    setBusy(true); setMsg("");
    try { const path = await uploadAudio(fl, d.direct); setF({ ...f, path, url: "", fileName: fl.name, name: f.name || fl.name.replace(/\.[a-z0-9]+$/i, "") }); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  async function add() {
    setBusy(true); setMsg("");
    try { await post("/api/admin/studio/beds", { ...f, url: f.path ? undefined : f.url, path: f.path || undefined }); setF({ name: "", kind: f.kind, url: "", path: "", fileName: "" }); onDone(); setMsg("✅ נשמר"); }
    catch (e: any) { setMsg(e.message); }
    setBusy(false);
  }
  return (
    <div className="panel">
      <h3>רקעים</h3>
      <p className="muted small" style={{ margin: "0 0 8px" }}>מוזיקה וגלים שנשמרים פעם אחת ומשמשים כל פרק. אפשר לייבא את המוזיקה והגלים שיצרנו ל"נומי" ב-ElevenLabs, בקישור או בקובץ, ומאז הם לא עולים קרדיטים.</p>
      {d.beds.map((b) => (
        <div key={b.id} className="row" style={{ justifyContent: "space-between", gap: 8, padding: "6px 0", borderBottom: "1px dashed var(--line)" }}>
          <div><b translate="no">{b.name}</b> <span className="muted small"><Ico n={b.kind === "music" ? "note" : "wave"} />{`${b.kind === "music" ? "מוזיקה" : "גלים"} · ${mins(b.duration)}`}</span></div>
          <div className="row" style={{ gap: 6 }}><audio controls preload="none" src={`/api/admin/studio/beds?play=${b.id}`} style={{ height: 32, maxWidth: 200 }} />
            <button className="btn ghost small" onClick={async () => { if (!await ask(`למחוק את "${b.name}"?`, { ok: "מחיקה", danger: true })) return; await fetch(`/api/admin/studio/beds?id=${b.id}`, { method: "DELETE" }); onDone(); }}><Ico n="trash" /></button></div>
        </div>
      ))}
      <div style={{ marginTop: 10 }}>
        <div className="row" style={{ gap: 10 }}>
          <div style={{ flex: 2, minWidth: 160 }}><label>שם</label><input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="למשל: לגונה רגועה" maxLength={60} /></div>
          <div style={{ flex: 1, minWidth: 120 }}><label>סוג</label><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}><option value="music"><Ico n="note" />מוזיקה</option><option value="waves"><Ico n="wave" />גלים / רעשי רקע</option></select></div>
        </div>
        <label>קישור מ-ElevenLabs</label><input type="text" dir="ltr" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value, path: "", fileName: "" })} placeholder="https://elevenlabsusercontent.com/…" />
        <p className="small" style={{ margin: "6px 0 0" }}>{f.fileName ? <><Ico n="folder" />{`${f.fileName} הועלה. `}</> : "או: "}<button className="linkbtn" onClick={() => pick.current?.click()} disabled={busy}><Ico n="folder" />להעלות קובץ</button></p>
        <input ref={pick} type="file" accept="audio/*" hidden onChange={(e) => { const x = e.target.files?.[0]; e.target.value = ""; if (x) file(x); }} />
        {msg && <div className={msg.startsWith("✅") ? "okbox small" : "err"}>{msg}</div>}
        <button className="btn primary" style={{ marginTop: 10 }} disabled={busy || !f.name.trim() || (!f.url.trim() && !f.path)} onClick={add}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="plus" />{"לשמור רקע"}</>}</button>
      </div>
    </div>
  );
}

function OneOrig({ o, d, onChange }: { o: Orig; d: Data; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [edit, setEdit] = useState<number | null>(null);
  const [text, setText] = useState("");
  const [meta, setMeta] = useState<{ title: string; about: string; ages: string[]; tags: string[]; theme: string; when: string } | null>(null);
  async function act(key: string, body: any, okMsg = "") {
    setBusy(key); setMsg("");
    let ok = false;
    try { await post(`/api/admin/studio/${o.id}`, body); ok = true; if (okMsg) setMsg(okMsg); onChange(); }
    catch (e: any) { setMsg(e.message); }
    setBusy(null);
    return ok;
  }
  async function del() {
    if (!await ask(`למחוק את "${o.title}" ואת ההקראות שלו?${o.entry && !o.series ? " הכרטיס יירד גם מהספרייה." : o.series && o.status === "published" ? " הפרק יירד מהסדרה." : ""}`)) return;
    await fetch(`/api/admin/studio/${o.id}`, { method: "DELETE" }); onChange();
  }
  const total = o.mixed?.duration || o.tracks.reduce((a, t) => a + t.duration, 0);
  const voice = o.voice === "imported" ? "קובץ מוכן" : d.voices.find((v) => v.id === o.voice)?.name || o.voice;
  const series = d.series.find((s) => s.id === o.series);
  const ch = d.characters.find((c) => c.id === o.character);
  const complete = !!o.mixed || o.tracks.length >= o.segments.length;
  const working = ["queued", "generating", "mixing", "draft"].includes(o.status);
  return (
    <div className="panel orig">
      <div className="row" style={{ justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
        <h3 style={{ margin: 0 }} translate="no">{series ? `${series.title} · ${o.ep ? `פרק ${o.ep}: ` : ""}${o.title}` : o.title}</h3>
        <span className={`pill ${o.status === "error" ? "bad" : o.status === "published" ? "ok" : "wait"}`}>{STATUS[o.status] || o.status}{["queued", "generating"].includes(o.status) ? ` ${o.tracks.length}/${o.segments.length}` : ""}</span>
      </div>
      <p className="muted small" style={{ margin: "4px 0 8px" }}>{`${voice}${ch ? ` · ${ch.name}` : ""}${o.chars ? ` · ${o.chars.toLocaleString()} תווים` : ""}${total ? ` · ${mins(total)} דקות` : ""}${o.status === "scheduled" && o.publishAt ? ` · יעלה ב-${when(o.publishAt)}` : ""}`}</p>
      {o.error && <div className="err small" role="alert">{o.error}</div>}
      {o.mixed && <div style={{ marginBottom: 8 }}><b className="small"><Ico n="headphones" />הפרק המלא, עם הרקע</b><audio controls preload="none" src={`/api/admin/studio/${o.id}/audio/mix?v=${o.mixed.v}`} style={{ width: "100%" }} /></div>}
      {o.voice !== "imported" && <details open={!o.mixed}><summary className="small">{`החלקים (${o.segments.length})`}</summary>
        <ol className="parts">
          {o.segments.map((s, i) => {
            const t = o.tracks[i];
            return (
              <li key={i}>
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <b className="small" translate="no" style={{ flex: 1, minWidth: 120 }}>{s.title}</b>
                  {t ? <audio controls preload="none" src={`/api/admin/studio/${o.id}/audio/${i}?v=${t.v}`} style={{ height: 34, maxWidth: 260 }} /> : <span className="muted small">{o.status === "generating" && i === o.tracks.length ? "מקריאים…" : "עוד לא הוקרא"}</span>}
                  {t && <button className="linkbtn small" onClick={() => { setEdit(edit === i ? null : i); setText(s.text); }}>{edit === i ? "סגירה" : <><Ico n="pencil" />{"תיקון"}</>}</button>}
                </div>
                {edit === i && (
                  <div style={{ marginTop: 6 }}>
                    <textarea value={text} onChange={(e) => setText(e.target.value)} style={{ minHeight: 140 }} />
                    <p className="muted small" style={{ margin: "4px 0" }}>{`מילה יצאה לא נכון? אפשר להוסיף ניקוד, או לכתוב אותה אחרת. ההקראה מחדש עולה כ-${text.length.toLocaleString()} קרדיטים${o.mixed ? ", והפרק יורכב שוב לבד" : ""}.`}</p>
                    <button className="btn primary small" disabled={!!busy} onClick={() => act(`redo${i}`, { action: "redo", idx: i, text }, "✅ החלק הוקרא מחדש").then((ok) => ok && setEdit(null))}>
                      {busy === `redo${i}` ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="refresh" />{`להקריא שוב את החלק הזה`}</>}</button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </details>}
      {meta && (
        <div style={{ marginTop: 8 }}>
          <label>שם</label><input type="text" value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} maxLength={80} />
          <label>תיאור קצר</label><input type="text" value={meta.about} onChange={(e) => setMeta({ ...meta, about: e.target.value })} maxLength={200} />
          {!o.series && <><label>גילים</label><Chips all={AGES} on={meta.ages} set={(v) => setMeta({ ...meta, ages: v })} /><label>נושאים</label><Chips all={TAGS} on={meta.tags} set={(v) => setMeta({ ...meta, tags: v })} />
            <label>רקע לכריכה</label><select value={meta.theme} onChange={(e) => setMeta({ ...meta, theme: e.target.value })}><option value="">אוטומטי</option>{THEMES.map((t) => <option key={t} value={t}>{t}</option>)}</select></>}
          {o.status !== "published" && <><label>מתי לפרסם</label><input type="datetime-local" value={meta.when} onChange={(e) => setMeta({ ...meta, when: e.target.value })} /></>}
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn primary small" disabled={!!busy} onClick={() => act("meta", { action: "edit", ...meta, theme: meta.theme || null, publish_at: o.status === "published" ? undefined : fromLocal(meta.when) }, o.status === "published" ? "✅ נשמר, והכרטיס בספרייה עודכן" : "✅ נשמר").then((ok) => ok && setMeta(null))}>שמירה</button>
            <button className="btn ghost small" onClick={() => setMeta(null)}>ביטול</button>
          </div>
        </div>
      )}
      {msg && <div className={msg.startsWith("✅") ? "okbox small" : "err small"}>{msg}</div>}
      <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
        {complete && !working && o.status !== "published" && <button className="btn primary" disabled={!!busy} onClick={() => act("pub", { action: "publish" }, series ? "✅ הפרק פורסם, ונשלח לכל מי שעוקב אחרי הסדרה" : "✅ פורסם בספרייה")}>{busy === "pub" ? <span className="spin" role="img" aria-label="טוען" /> : series ? <><Ico n="books" />{"לפרסם את הפרק עכשיו"}</> : <><Ico n="books" />{"לפרסם בספרייה"}</>}</button>}
        {o.status === "published" && !series && <button className="btn ghost" disabled={!!busy} onClick={() => act("pub", { action: "publish" }, "✅ הכרטיס עודכן")}><Ico n="refresh" />לעדכן בספרייה</button>}
        {!meta && !working && <button className="btn ghost" onClick={() => setMeta({ title: o.title, about: o.about || "", ages: o.ages || [], tags: o.tags || [], theme: o.theme || "", when: toLocal(o.publishAt) })}>{o.status === "published" ? <><Ico n="pencil" />{"פרטים"}</> : <><Ico n="pencil" />{"פרטים ותזמון"}</>}</button>}
        {o.mixed && o.voice !== "imported" && !working && <button className="btn ghost" disabled={!!busy} onClick={() => act("mix", { action: "remix" }, "✅ הורכב מחדש עם הרקע של הדמות")}>{busy === "mix" ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="sliders" />{"להרכיב שוב"}</>}</button>}
        {(o.entry || series?.entry_id) && o.status === "published" && <a className="btn ghost" href={`/c/${series?.entry_id || o.entry}`}>לכרטיס בספרייה</a>}
        {(o.status === "error" || (!complete && !working)) && <button className="btn ghost" disabled={!!busy} onClick={() => act("res", { action: "resume" })}><Ico n="play" />להמשיך להקריא</button>}
        <button className="btn ghost" onClick={del}><Ico n="trash" />מחיקה</button>
      </div>
    </div>
  );
}
