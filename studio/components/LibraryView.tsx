"use client";
import { radioQuiet } from "@/lib/radio";
import Glide from "./Glide";
import { useEffect, useRef, useState } from "react";
import Loader from "./Loader";
import { AGES } from "@/lib/ages";
import { TAGS } from "@/lib/tags";
import FlipCard from "./FlipCard";
import { Parade } from "./Doodles";
import { SEED_LINKS } from "./seedLinks";
import Requests from "./Requests";
import WhatsAppShare from "./WhatsAppShare";
import { NotifyPrompt } from "./AppBits";
import Ico, { IcoText } from "./Ico";
import { ask, askText, askChoice } from "./Dialog";
import { REJECT_REASONS } from "@/lib/review-reasons";

type Entry = { fresh?: boolean; tags: string[]; tagsSet?: boolean; original?: boolean; reports?: number; preview?: boolean; pick?: boolean; ages: string[]; agesSet?: boolean; hidden?: boolean; pending?: boolean; canShow?: boolean; links?: string[]; id: string; title: string; about: string; adds: number; likes: number; liked: boolean; updated_at: number; mine: boolean; kind: "ready" | "links"; youtube: boolean;
  tracks: { title: string; icon: string | null; duration: number }[]; sources: string[]; creator?: { name: string; partner?: string } | null };

const day = (ms: number) => { const d = new Date(ms); return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`; };

export default function LibraryView({ loggedIn, yoto, admin }: { loggedIn: boolean; yoto: boolean; admin: boolean }) {
  const [list, setList] = useState<Entry[] | null>(null);
  const [foreign, setForeign] = useState(false);
  const [abroad, setAbroad] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");
  const [sort, setSort] = useState<"likes" | "adds" | "new">("new");
  const revealed = useRef(false); // the first batch of cards rises in once, later filtering just swaps
  const [burst, setBurst] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [kid, setKid] = useState<string | null | undefined>(undefined);
  const [topic, setTopic] = useState<string | null>(null);
  const load = (t = text, ab = abroad) => fetch(`/api/library?q=${encodeURIComponent(t)}${ab ? "&abroad=1" : ""}`).then((r) => r.json()).then((d) => { setList(d.cards || []); setForeign(!!d.foreign); if (d.purged) setErr(`🧹 נמחקו מהספרייה ${d.purged} כרטיסים מוסתרים.`); setKid((k) => (k === undefined ? d.me?.kidAge ?? null : k)); }).catch(() => setList([]));
  /** The kid's age: saved in the account, so it's there next time and on other devices. */
  function chooseAge(a: string | null) {
    setKid(a);
    if (!loggedIn) return;
    fetch("/api/account", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kidAge: a || "" }) }).catch(() => {});
  }
  const fits = (e: Entry) => !!kid && e.ages.includes(kid);
  /* a 30-second taste of a card's first track; one at a time */
  const [playing, setPlaying] = useState<{ id: string; left: number; loading: boolean } | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const timer = useRef<any>(null);
  function stopPreview() { audio.current?.pause(); clearInterval(timer.current); setPlaying(null); }
  function preview(e: Entry) {
    if (playing?.id === e.id) return stopPreview();
    stopPreview();
    const a = audio.current || (audio.current = new Audio());
    a.src = `/api/library/${e.id}/preview`; a.currentTime = 0;
    setPlaying({ id: e.id, left: 30, loading: true });
    a.oncanplay = () => setPlaying((p) => (p && p.id === e.id ? { ...p, loading: false } : p));
    a.onended = stopPreview;
    a.onerror = () => { stopPreview(); setErr("לא הצלחתי לנגן את הקטע הזה"); };
    radioQuiet();
    a.play().catch(() => stopPreview());
    const t0 = Date.now();
    timer.current = setInterval(() => {
      const left = 30 - Math.floor((Date.now() - t0) / 1000);
      if (left <= 0) stopPreview(); else setPlaying((p) => (p && p.id === e.id ? { ...p, left } : p));
    }, 500);
  }
  useEffect(() => () => { audio.current?.pause(); clearInterval(timer.current); }, []);
  /** Greyed out and unusable: hidden cards, except the ones the admin hid with the button, which work as usual for the admin. */
  const off = (e: Entry) => !!e.hidden && !(admin && (e.canShow || e.pending));
  /** The admin's decision on a card waiting for approval. */
  async function review(e: Entry, approve: boolean) {
    let why: { id: string; note: string } | null = null;
    if (!approve) {
      why = await askChoice(`לא לאשר את "${e.title}"? הכרטיס לא ייכנס לספרייה, ומי ששיתף אותו יקבל הודעה עם הסיבה. אצלו הכרטיס ממשיך לעבוד כרגיל.\n\nלמה?`,
        REJECT_REASONS.map(({ id, label }) => ({ id, label })), { ok: "לא לאשר", danger: true, other: "other" });
      if (!why) return;
    }
    const r = await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ approve, reason: why?.id, note: why?.note }) });
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error || "משהו השתבש");
    else setErr(approve ? `✅ "${e.title}" אושר ונכנס לספרייה.` : `"${e.title}" לא אושר.`);
    load();
  }
  const playBtn = (e: Entry) => e.preview && !off(e) ? (
    <button className={`share play${playing?.id === e.id ? " on" : ""}`} onClick={() => preview(e)} title="האזנה לחצי דקה מהרצועה הראשונה">
      {playing?.id === e.id ? (playing.loading ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="pause" />{`${playing.left}`}</>) : <><Ico n="play" />{"האזנה"}</>}
    </button>) : null;
  async function report(e: Entry) {
    const reason = await askText(`מה הבעיה בכרטיס "${e.title}"?\nלמשל: לא מתאים לילדים, זכויות יוצרים, לא עובד`);
    if (reason === null) return;
    const r = await fetch(`/api/library/${e.id}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) });
    const d = await r.json().catch(() => ({}));
    setErr(r.ok ? "🚩 תודה! הדיווח נשלח, ונבדוק את הכרטיס." : d.error || "משהו השתבש");
  }
  async function clearReports(e: Entry) {
    await fetch(`/api/library/${e.id}/report`, { method: "DELETE" });
    setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, reports: 0, hidden: false } : x)));
  }
  const SHOW_FROM = 3; // hearts and adds are counted from the first, but shown from 3 on
  async function togglePick(e: Entry) {
    setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, pick: !e.pick } : x)));
    await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pick: !e.pick }) });
  }
  async function setAges(e: Entry, ages: string[]) {
    setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, ages, agesSet: true } : x)));
    await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ages }) });
  }
  async function setTags(e: Entry, tags: string[]) {
    setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, tags, tagsSet: true } : x)));
    await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tags }) });
  }
  useEffect(() => { const h = setTimeout(() => load(text), 250); return () => clearTimeout(h); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [text]);

  const [picker, setPicker] = useState<{ e: Entry; on: boolean[] } | null>(null);
  async function add(e: Entry, only?: number[]) {
    // a visitor: sign up (free), then connect Yoto, then back to this card's page to add it
    if (!loggedIn) return (location.href = `/?next=${encodeURIComponent(`/c/${e.id}`)}#auth`);
    if (!yoto) return (location.href = "/api/yoto/connect?back=/library");
    // a ready card with several tracks: choose which to take first
    if (!only && e.kind === "ready" && e.tracks.length > 1) return setPicker({ e, on: e.tracks.map(() => true) });
    setPicker(null); setBusy(e.id); setErr("");
    const r = await fetch(`/api/library/${e.id}/add`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(only && only.length < e.tracks.length ? { only } : {}) });
    const d = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return setErr(d.error || "ההוספה נכשלה");
    location.href = `/jobs/${d.jobId}`;
  }
  async function like(e: Entry) {
    if (!loggedIn) return (location.href = "/?next=/library#auth");
    const on = !e.liked;
    setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, liked: on, likes: Math.max(0, x.likes + (on ? 1 : -1)) } : x)));
    if (on) { setBurst(e.id); setTimeout(() => setBurst((b) => (b === e.id ? null : b)), 700); }
    const r = await fetch(`/api/library/${e.id}/like`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ on }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setList((l) => (l || []).map((x) => (x.id === e.id ? { ...x, liked: d.liked, likes: d.likes } : x)));
  }
  // "most loved" shows only cards with hearts, "most added" only cards someone added
  // a chosen age shows only the cards marked for that age (cards nobody marked stay out until they are)
  const shown = (list || []).filter((e) => !kid || e.ages.includes(kid)).filter((e) => !topic || e.tags.includes(topic)).filter((e) => sort === "likes" ? e.likes > 0 : sort === "adds" ? e.adds > 0 : true).sort((a, b) => Number(!!b.pending && admin) - Number(!!a.pending && admin) || Number(off(a)) - Number(off(b)) || Number(fits(b)) - Number(fits(a)) || (sort === "new" ? Number(!!b.pick) - Number(!!a.pick) : 0) ||
    (sort === "likes" ? b.likes - a.likes || b.adds - a.adds : sort === "adds" ? b.adds - a.adds || b.likes - a.likes : b.updated_at - a.updated_at));
  /** Share a card: the phone's share sheet, or WhatsApp on a computer. The link opens a page with the card's cover. */
  async function share(e: Entry) {
    const url = `${location.origin}/c/${e.id}?from=share`;
    const text = `🎧 "${e.title}" – כרטיס מוכן ל-Yoto. מוסיפים אותו לנגן בלחיצה:`;
    try {
      if (navigator.share) { await navigator.share({ title: e.title, text, url }); return; }
    } catch (x: any) { if (x?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(url); setCopied(e.id); setTimeout(() => setCopied(null), 2500); } catch {}
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener");
  }
  /** Hide a card from the library, or show it again: nothing is deleted, and whoever added it keeps it. */
  async function hide(e: Entry) {
    if (!await ask(`להסתיר את "${e.title}" מהספרייה? אחרים לא יראו אותו, ומי שכבר הוסיף אותו ישאיר אותו אצלו. אפשר להחזיר אותו בכל רגע.`)) return;
    await fetch(`/api/library/${e.id}`, { method: "DELETE" }); load();
  }
  async function unhide(e: Entry) {
    const r = await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ hidden: false }) });
    if (!r.ok) setErr((await r.json().catch(() => ({}))).error || "לא הצלחנו להחזיר את הכרטיס");
    load();
  }
  const picked = picker ? picker.on.filter(Boolean).length : 0;

  /* "I'm feeling lucky": a quick shuffle through covers, then one surprise card. Loved cards come up a little more often. */
  const [lucky, setLucky] = useState<{ e: Entry; rolling: boolean } | null>(null);
  const luckyPool = () => { const all = (list || []).filter((e) => !e.hidden); const mine = all.filter(fits); return mine.length ? mine : all; };
  function feelingLucky() {
    const pool = luckyPool();
    if (!pool.length) return;
    const prev = lucky?.e.id;
    const weighted = pool.flatMap((e) => Array(1 + Math.min(4, e.likes)).fill(e)).filter((e) => pool.length < 2 || e.id !== prev);
    const pick = weighted[Math.floor(Math.random() * weighted.length)];
    let n = 0;
    const spin = () => {
      n++;
      if (n < 9 && pool.length > 1) {
        setLucky({ e: pool[Math.floor(Math.random() * pool.length)], rolling: true });
        setTimeout(spin, 60 + n * 18);
      } else setLucky({ e: pick, rolling: false });
    };
    spin();
  }
  const luckyNow = lucky ? (list || []).find((x) => x.id === lucky.e.id) || lucky.e : null;
  return (
    <div className="wrap">
      <NotifyPrompt />
      {luckyNow && (
        <div className="modal" role="dialog" aria-modal="true" onClick={(x) => { if (x.target === x.currentTarget) setLucky(null); }}>
          <div className="modalbox luckybox">
            <button className="x" onClick={() => { setLucky(null); stopPreview(); }} aria-label="סגירה"><Ico n="x" /></button>
            <h3>{lucky!.rolling ? <><Ico n="dice" />{"מגרילים…"}</> : <><Ico n="gift" />{"ההפתעה שלכם!"}</>}</h3>
            <div className={`luckycard${lucky!.rolling ? " rolling" : " landed"}`}>
              <img src={`/api/img/library/${luckyNow.id}?v=${luckyNow.updated_at}`} alt={luckyNow.title} />
            </div>
            <p className="luckytitle" translate="no"><b>{luckyNow.title}</b></p>
            {!lucky!.rolling && <>
              {luckyNow.about && <p className="small muted" style={{ textAlign: "center", margin: "0 0 8px" }}>{luckyNow.about}</p>}
              {luckyNow.tracks.length > 0 && <p className="small muted" style={{ textAlign: "center", margin: "0 0 10px" }}>{`${luckyNow.tracks.length === 1 ? "רצועה אחת" : `${luckyNow.tracks.length} רצועות`}${luckyNow.adds >= SHOW_FROM ? ` · ${luckyNow.adds} הוסיפו` : ""}`}</p>}
              <div className="row" style={{ justifyContent: "center", gap: 8, marginBottom: 12 }}>
                <button className={`heart${luckyNow.liked ? " on" : ""}${burst === luckyNow.id ? " burst" : ""}`} onClick={() => like(luckyNow)} aria-pressed={luckyNow.liked} aria-label={luckyNow.liked ? "ביטול אהבתי" : "אהבתי"}>
                  <span className="h hfill"><Ico n="heart_empty" /><span className="hf"><Ico n="heart" /></span></span>{luckyNow.likes >= SHOW_FROM && <span>{luckyNow.likes}</span>}
                </button>
                {playBtn(luckyNow)}
                <button className="share" onClick={() => share(luckyNow)}>{copied === luckyNow.id ? <><Ico n="check" />{"הקישור הועתק"}</> : <><Ico n="share" />{"שיתוף"}</>}</button>
              </div>
              <button className="btn primary big" style={{ width: "100%" }} onClick={() => { setLucky(null); add(luckyNow); }} disabled={busy === luckyNow.id}><Ico n="plus" />להוסיף ל-Yoto שלי</button>
              {luckyPool().length > 1 && <button className="btn ghost" style={{ width: "100%", marginTop: 8 }} onClick={feelingLucky}><Ico n="dice" />עוד הפתעה</button>}
            </>}
          </div>
        </div>
      )}
      {picker && (
        <div className="modal" role="dialog" aria-modal="true" onClick={(x) => { if (x.target === x.currentTarget) setPicker(null); }}>
          <div className="modalbox">
            <button className="x" onClick={() => setPicker(null)} aria-label="סגירה"><Ico n="x" /></button>
            <h3>אילו רצועות להוסיף?</h3>
            <p className="muted small">"{picker.e.title}" · אפשר להוריד רצועות שלא מתאימות לכם, והכרטיס ייבנה רק עם השאר.</p>
            <div className="row" style={{ gap: 8, margin: "6px 0" }}>
              <button className="chipbtn" onClick={() => setPicker({ ...picker, on: picker.on.map(() => true) })}>לבחור הכל</button>
              <button className="chipbtn" onClick={() => setPicker({ ...picker, on: picker.on.map(() => false) })}>לנקות</button>
            </div>
            <ul className="tracks pick">
              {picker.e.tracks.map((t, i) => (
                <li key={i} onClick={() => setPicker({ ...picker, on: picker.on.map((v, k) => (k === i ? !v : v)) })} className={picker.on[i] ? "" : "off"}>
                  <input type="checkbox" aria-label={t.title} checked={picker.on[i]} readOnly />
                  {t.icon && <img src={`/api/img/icon/${encodeURIComponent(t.icon)}`} alt={`אייקון: ${t.title}`} />}
                  <span className="t">{t.title}</span>
                  {t.duration > 0 && <span className="dur">{Math.round(t.duration / 60)} דק׳</span>}
                </li>
              ))}
            </ul>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn primary" disabled={!picked} onClick={() => add(picker.e, picker.on.map((v, i) => (v ? i : -1)).filter((i) => i >= 0))}><Ico n="plus" />להוסיף {picked === picker.on.length ? "את כל הכרטיס" : `${picked} רצועות`}</button>
              <button className="btn ghost" onClick={() => setPicker(null)}>ביטול</button>
            </div>
          </div>
        </div>
      )}
      <div className="hero" style={{ paddingTop: 4 }}>
        <Parade names={["chest", "star", "bear", "moon", "rabbit", "notes", "rainbow"]} size={46} />
        <h1>ספריית כרטיסים מוכנים 📚</h1>
        <p className="muted">כרטיסים שאנשים כבר הכינו ושעבדו להם. לוחצים על "להוסיף ל-Yoto שלי", והכרטיס נבנה בחשבון שלכם עם אותם אייקונים ואותה כריכה.</p>
      </div>
      <div className="panel" style={{ padding: 14 }}>
        <input type="text" value={text} onChange={(e) => setText(e.target.value)} placeholder="🔍 חיפוש: לילה טוב, חנוכה, סיפורים…" aria-label="חיפוש בספרייה" />
        <div className="sorts" role="group" aria-label="מיון">
          <Glide />
          {([["new", "🆕 חדשים"], ["likes", "❤️ הכי אהובים"], ["adds", "➕ הכי מוסיפים"]] as const).map(([k, l]) => (
            <button key={k} aria-pressed={sort === k} className={`chipbtn${sort === k ? " on" : ""}`} onClick={() => setSort(k)}><IcoText t={l} /></button>
          ))}
          <button className="chipbtn lucky" onClick={feelingLucky} disabled={!luckyPool().length} title="כרטיס אחד בהפתעה"><Ico n="dice" />בא לי הפתעה</button>
        </div>
        <div className="ages" role="group" aria-label="גיל">
          <span className="small muted"><Ico n="baby" />לאיזה גיל?</span>
          <button aria-pressed={!kid} className={`chipbtn small${!kid ? " on" : ""}`} onClick={() => chooseAge(null)}>כל הגילים</button>
          {AGES.map((a) => <button key={a.id} aria-pressed={kid === a.id} className={`chipbtn small${kid === a.id ? " on" : ""}`} onClick={() => chooseAge(a.id)} title={a.label}>{a.short}</button>)}
        </div>
        <div className="ages topics" role="group" aria-label="נושא">
          <span className="small muted"><Ico n="tag" />נושא:</span>
          <button aria-pressed={!topic} className={`chipbtn small${!topic ? " on" : ""}`} onClick={() => setTopic(null)}>הכל</button>
          {TAGS.map((t) => <button key={t.id} aria-pressed={topic === t.id} className={`chipbtn small${topic === t.id ? " on" : ""}`} onClick={() => setTopic(topic === t.id ? null : t.id)}><IcoText t={t.label} /></button>)}
        </div>
      </div>
      {loggedIn && <Requests entries={list || []} admin={admin} />}
      {err && <div className="err" role="alert">{err}</div>}
      {admin && <p className="small" style={{ textAlign: "center", margin: "6px 0" }}><label style={{ display: "inline-flex", gap: 6, alignItems: "center", fontWeight: 600 }}><input type="checkbox" checked={abroad} onChange={(e) => { setAbroad(e.target.checked); load(text, e.target.checked); }} /><Ico n="globe" />{"לראות כמו גולש מחו\"ל (בלי הכרטיסים בעברית)"}</label></p>}
      {admin && <div className="admintools"><AdminImport onDone={() => load()} /><AdminAdd onDone={() => load()} />
        {(list || []).some((e) => e.hidden && !e.canShow && !e.pending) && <button className="btn ghost" onClick={async () => {
          const n = (list || []).filter((e) => e.hidden && !e.canShow && !e.pending).length;
          if (!await ask(`למחוק לצמיתות ${n} כרטיסים מוסתרים מהספרייה?`, { ok: "מחיקה", danger: true })) return;
          const r = await fetch("/api/library/purge", { method: "POST" }).then((x) => x.json()).catch(() => ({}));
          setErr(`🧹 נמחקו ${r.removed ?? 0} כרטיסים מוסתרים.`); load();
        }}><Ico n="broom" />מחיקת הכרטיסים המוסתרים</button>}</div>}
      {list === null ? <LibSkeleton /> : list.length === 0 ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <p><b>{text ? "לא נמצא כרטיס כזה." : "הספרייה עוד ריקה."}</b></p>
          <p className="muted small">יצרתם כרטיס שאתם אוהבים? בעמוד העריכה של הכרטיס יש כפתור "🌍 שיתוף בספרייה".</p>
          {foreign && <p className="muted small">מחוץ לישראל מוצגים כאן רק כרטיסים באנגלית. כרטיסים בעברית יופיעו אם תעברו לעברית בתפריט השפה.</p>}
        </div>
      ) : !shown.length ? (
        <div className="panel" style={{ textAlign: "center" }}>
          <p><b>{kid && !(list || []).some((e) => e.ages.includes(kid)) ? "עוד אין כרטיסים שסומנו לגיל הזה." : topic && !(list || []).some((e) => e.tags.includes(topic)) ? "עוד אין כרטיסים בנושא הזה." : sort === "likes" ? "עוד אף כרטיס לא קיבל ❤️." : "עוד אף כרטיס לא נוסף."}</b></p>
          <p className="muted small">{sort === "likes" ? "לוחצים על הלב של כרטיס שאהבתם, והוא יופיע כאן." : "כרטיסים שחברים הוסיפו ל-Yoto שלהם יופיעו כאן."} <button className="linkbtn" onClick={() => { setSort("new"); setTopic(null); chooseAge(null); }}>לכל הכרטיסים</button></p>
        </div>
      ) : (
        <div className={`gallery libgrid${revealed.current ? "" : " reveal"}`} onAnimationEnd={() => { revealed.current = true; }}>
          {shown.map((e) => (
            <div key={e.id} className={off(e) ? "libhidden" : ""}>
            <FlipCard noEdit badge={e.fresh ? "✨ חדש" : undefined} coverSrc={`/api/img/library/${e.id}?v=${e.updated_at}`}
              card={{ id: e.id, title: e.title, tracks: e.tracks }}
              emptyBack={e.kind === "links" ? <p className="small" style={{ opacity: .85 }}>הכרטיס נבנה מהמקורות האלה, ותוכלו לבחור את הרצועות לפני שהוא נוצר:<br /><b dir="ltr">{e.sources.join(" · ")}</b></p> : null}
              footer={
                <div className="libfoot">
                  {e.about && <p className="small muted" style={{ margin: "2px 0 8px" }}>{e.about}</p>}
                  <div className="libmeta small">
                    {e.ages.length > 0 && <span className="agebadge"><Ico n="baby" />{`גילאי ${[...e.ages].sort().join(", ")}`}</span>}
                    {e.creator && <span className="by" translate="no">{e.creator.partner ? <a href={`/podcasts/${e.creator.partner}`}>{`מאת ${e.creator.name}`}</a> : `מקור: ${e.creator.name}`}</span>}
                    {e.updated_at > 0 && <span className="muted">{`עודכן ${day(e.updated_at)}`}</span>}
                  </div>
                  <div className="row" style={{ justifyContent: "center", gap: 6, marginBottom: 8 }}>
                    {e.pending && <span className="pill wait" title={admin ? "רק אתה רואה אותו עד שתאשר." : "הכרטיס יופיע לכולם אחרי שנאשר אותו."}><Ico n="lock" />מחכה לאישור</span>}
                    {admin && e.hidden && e.canShow && <span className="pill wait" title="רק אתה רואה אותו. לכל השאר הוא לא בספרייה."><Ico n="lock" />מוסתר</span>}
                    {e.original ? <span className="pill pick"><Ico n="mic" />הפקה שלנו</span> : e.pick && <span className="pill pick"><Ico n="star" />בחירה שלנו</span>}
                    {fits(e) && <span className="pill ok"><Ico n="baby" />מתאים לגיל</span>}
                    {e.kind === "links" && <span className="pill wait">עם שלב בחירה</span>}
                    {e.youtube && <span className="pill run" title="צריך את תוכנת העזר במחשב"><Ico n="play" />יוטיוב</span>}
                    {e.adds >= SHOW_FROM && <span className="pill ok">{e.adds} הוסיפו</span>}
                    <button className={`heart${e.liked ? " on" : ""}${burst === e.id ? " burst" : ""}`} onClick={() => like(e)} disabled={off(e)} aria-pressed={e.liked} aria-label={e.liked ? "ביטול אהבתי" : "אהבתי"} title={e.liked ? "ביטול אהבתי" : "אהבתי"}>
                      <span className="h hfill"><Ico n="heart_empty" /><span className="hf"><Ico n="heart" /></span></span>{e.likes >= SHOW_FROM && <span>{e.likes}</span>}
                    </button>
                    {playBtn(e)}
                    {loggedIn && !e.mine && !e.hidden && <button className="share" onClick={() => report(e)} title="דיווח על הכרטיס" aria-label="דיווח על הכרטיס"><Ico n="flag" /></button>}
                    {!off(e) && <WhatsAppShare id={e.id} title={e.title} small copy={false} />}{!off(e) && <button className="share" onClick={() => share(e)} title="שיתוף בכל מקום">{copied === e.id ? <><Ico n="check" />{"הקישור הועתק"}</> : <Ico n="share" />}</button>}
                  </div>
                  <button className="btn primary" style={{ width: "100%" }} onClick={() => add(e)} disabled={busy === e.id || off(e)}>{busy === e.id ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="plus" />{loggedIn ? "להוסיף ל-Yoto שלי" : "אני רוצה את הכרטיס הזה"}</>}</button>
                  {(e.mine || admin) && (
                    <details className="cardtools" open={off(e) || (admin && e.pending) || undefined}>
                      <summary><Ico n="gear" />ניהול{admin && e.reports ? ` · 🚩 ${e.reports}` : ""}</summary>
                      {admin && e.pending && <div className="row" style={{ gap: 6, marginTop: 6 }}>
                        <button className="btn primary small" style={{ flex: 1, padding: "6px" }} onClick={() => review(e, true)}><Ico n="check" />אישור לספרייה</button>
                        <button className="btn ghost small" style={{ flex: 1, padding: "6px" }} onClick={() => review(e, false)}>לא לאשר</button>
                      </div>}
                      {!admin && e.pending && <p className="small muted" style={{ margin: "6px 0 0" }}>הכרטיס נשלח לאישור. הוא יופיע לכולם בספרייה אחרי שנבדוק אותו.</p>}
                      {admin && !!e.reports && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => clearReports(e)}><Ico n="check" />{`${e.reports} דיווחים נבדקו, להחזיר לספרייה`}</button>}
                      {admin && !off(e) && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => togglePick(e)}>{e.pick ? <><Ico n="star" />{"להוריד מ'בחירה שלנו'"}</> : <><Ico n="star" />{"לסמן כבחירה שלנו"}</>}</button>}
                  {(e.mine || admin) && !e.hidden && <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => hide(e)}><Ico n="lock" />הסתרת הכרטיס</button>}
                  {e.hidden && e.canShow && <>
                    <p className="small muted" style={{ margin: "6px 0 0" }}>{admin ? "הכרטיס מוסתר מהספרייה. רק אתה רואה אותו, והוא עובד כרגיל." : "הכרטיס מוסתר. רק אתם רואים אותו כאן."}</p>
                    <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: "6px" }} onClick={() => unhide(e)}><Ico n="books" />להציג שוב בספרייה</button>
                  </>}
                  {(e.mine || admin) && !off(e) && (
                    <div className="agesedit" title="לאילו גילים הכרטיס מתאים">
                      <span className="small muted">גילים:</span>
                      {AGES.map((a) => { const on = e.ages.includes(a.id); return <button key={a.id} className={`agechip${on ? " on" : ""}`} onClick={() => setAges(e, on ? e.ages.filter((x) => x !== a.id) : [...e.ages, a.id])}>{a.short}</button>; })}
                    </div>
                  )}
                  {(e.mine || admin) && !off(e) && (
                    <div className="agesedit" title="באילו נושאים הכרטיס">
                      <span className="small muted">נושאים:</span>
                      {TAGS.map((t) => { const on = e.tags.includes(t.id); return <button key={t.id} className={`agechip${on ? " on" : ""}`} onClick={() => setTags(e, on ? e.tags.filter((x) => x !== t.id) : [...e.tags, t.id])}>{t.label}</button>; })}
                    </div>
                  )}
                  {admin && e.kind === "links" && <LinksEdit e={e} onDone={() => load()} />}
                    </details>
                  )}
                </div>
              } />
            </div>
          ))}
        </div>
      )}
      <p className="muted small" style={{ marginTop: 20, textAlign: "center" }}><Ico n="lock" />כל אחד יכול להסתכל בספרייה, ולהוסיף כרטיס לנגן צריך משתמש. נכנסים אליה רק פודקאסטים ציבוריים ותוכן שמותר לשתף. כרטיסים מיוטיוב, קבצים שהעליתם ותמונות אישיות לא משותפים. רואים כאן משהו שלא אמור להיות? כתבו לנו ונוריד אותו.</p>
    </div>
  );
}

/** Admin only: read every card already made from Yoto and put them on the shelf. */
function AdminImport({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [links, setLinks] = useState(SEED_LINKS);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function go() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/library/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(d.error || "הייבוא נכשל");
    const need = (d.fromYoto || []).filter((x: any) => !x.links).length;
    setMsg(`✅ ${d.snapshots} כרטיסים מהאתר, ${d.fromYoto.length} כרטיסים מה-Yoto (מהמחשב), ${d.extraLinks} כרטיסים מקישורים בודדים.` + (need ? ` ל-${need} כרטיסים לא נמצא קישור. הם מסומנים בקו מקווקו, ואפשר להדביק להם קישור.` : "") + (d.errors?.length ? ` שגיאות: ${d.errors.join(" · ")}` : ""));
    onDone();
  }
  if (!open) return <button className="btn primary" onClick={() => setOpen(true)}><Ico n="lock" />מנהל: ייבוא כל הכרטיסים שלי מ-Yoto</button>;
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>ייבוא הכרטיסים שלי לספרייה</h3>
      <p className="muted small">קורא מחשבון ה-Yoto שלך את כל הכרטיסים, עם הכריכה, האייקונים ושמות הרצועות. כרטיסים מהאתר נכנסים כמו שהם. לכרטיסים שנעשו במחשב משייכים קישור מהרשימה לפי שמות הרצועות, כדי שאחרים יוכלו להוריד אותם בעצמם. אפשר להריץ שוב בכל פעם, בלי כפילויות.</p>
      <label>קישורי המקור</label>
      <textarea value={links} onChange={(e) => setLinks(e.target.value)} style={{ minHeight: 140, direction: "ltr", fontSize: 12 }} />
      {msg && <div className={msg.startsWith("✅") ? "okbox" : "err"}>{msg}</div>}
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={go} disabled={busy}>{busy ? <><span className="spin" role="img" aria-label="טוען" /> קורא מ-Yoto… (עד כמה דקות)</> : <><Ico n="download" />{"לייבא"}</>}</button><button className="btn ghost" onClick={() => setOpen(false)}>סגירה</button></div>
    </div>
  );
}

function LinksEdit({ e, onDone }: { e: Entry; onDone: () => void }) {
  const [v, setV] = useState((e.links || []).join("\n"));
  const [open, setOpen] = useState(!!e.hidden);
  async function save() { await fetch(`/api/library/${e.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links: v }) }); onDone(); }
  if (!open) return <button className="btn ghost small" style={{ width: "100%", marginTop: 6, padding: 6 }} onClick={() => setOpen(true)}><Ico n="lock" />קישורים</button>;
  return (
    <div style={{ marginTop: 8, textAlign: "start" }}>
      {e.hidden && <p className="small" style={{ margin: "0 0 4px" }}><b><Ico n="lock" />מוסתר: לא נמצא קישור מקור.</b></p>}
      <textarea value={v} onChange={(x) => setV(x.target.value)} placeholder="קישור למקור של הכרטיס" style={{ minHeight: 60, direction: "ltr", fontSize: 12 }} />
      <button className="btn primary small" style={{ width: "100%", marginTop: 4, padding: 6 }} onClick={save}>שמירה ופרסום</button>
    </div>
  );
}

/** Admin only: put a card on the shelf from links (for cards made outside the site, e.g. on the computer). */
function AdminAdd({ onDone }: { onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: "", about: "", links: "", theme: "" });
  const [msg, setMsg] = useState("");
  async function save() {
    setMsg("");
    const r = await fetch("/api/library", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(f) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setMsg(d.error || "נכשל");
    setF({ title: "", about: "", links: "", theme: "" }); setOpen(false); onDone();
  }
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}><Ico n="lock" />מנהל: הוספת כרטיס מקישורים</button>;
  return (
    <div className="panel">
      <h3 style={{ marginTop: 0 }}>הוספת כרטיס לספרייה מקישורים</h3>
      <p className="muted small">לכרטיסים שנוצרו מחוץ לאתר, למשל במחשב. מי שיוסיף אותו יעבור את שלב הבחירה הרגיל.</p>
      <label>שם</label><input type="text" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
      <label>תיאור קצר</label><input type="text" value={f.about} onChange={(e) => setF({ ...f, about: e.target.value })} placeholder="למשל: סיפורים לגיל 3-6" />
      <label>קישורים (כל אחד בשורה)</label><textarea value={f.links} onChange={(e) => setF({ ...f, links: e.target.value })} />
      <label>רקע לכריכה</label>
      <select value={f.theme} onChange={(e) => setF({ ...f, theme: e.target.value })}>
        <option value="">אוטומטי</option>{["night", "stories", "morning", "sky", "meadow", "sea", "space", "candy", "confetti", "forest", "rainbow", "sunset"].map((t) => <option key={t} value={t}>{t}</option>)}
      </select>
      {msg && <div className="err" role="alert">{msg}</div>}
      <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={save}>הוספה לספרייה</button><button className="btn ghost" onClick={() => setOpen(false)}>ביטול</button></div>
    </div>
  );
}

/** Card-shaped placeholders while the library loads; shown only if loading takes more than 300ms, so a fast load doesn't flash. */
function LibSkeleton() {
  const [show, setShow] = useState(false);
  useEffect(() => { const t = setTimeout(() => setShow(true), 300); return () => clearTimeout(t); }, []);
  return (
    <div role="status" aria-live="polite">
      <span className="sr-only">מביאים את הכרטיסים…</span>
      {show && <div className="gallery libgrid skelgrid" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="skel"><div className="skelcard" /><div className="skelline" /><div className="skelline short" /></div>
      ))}</div>}
    </div>
  );
}
