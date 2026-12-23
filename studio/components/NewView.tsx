"use client";
import { Px } from "./Doodles";
import HoldButton from "./HoldButton";
import { useUploadFill } from "./UploadFill";
import { useEffect, useRef, useState } from "react";
import Recorder from "./Recorder";
import Ico from "./Ico";
import Similar, { type Match } from "./Similar";
import { ask } from "./Dialog";

type Alt = { kind: "show" | "episode" | "library"; title: string; show?: string; art?: string; link: string; why: string };
type AltRes = { url: string; title: string; author: string; alts: Alt[] };
const YT = /^https?:\/\/(?:[\w-]+\.)?(youtube\.com|youtu\.be)\//i;
type Up = { key: string; name: string; size: number; pct: number; pathname?: string; error?: string; ctl?: AbortController };
const MB = (n: number) => (n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0) + "MB";

const SP_MUSIC = /(open\.spotify\.com\/(?:intl-\w+\/)?(track|album|playlist|artist)\/)/i;

export default function NewView({ yoto, uid, local = false }: { yoto: boolean; uid: string; local?: boolean }) {
  const [links, setLinks] = useState("");
  // a link handed in from outside (a creator's "add to Yoto" link, or an email): already filled in
  useEffect(() => { const u = new URLSearchParams(location.search).get("url"); if (u && /^https?:\/\//i.test(u)) setLinks(u); }, []);
  const [ups, setUps] = useState<Up[]>([]);
  const fill = useUploadFill(ups);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  const [ytPop, setYtPop] = useState<null | "ask" | "local" | "search">(null);
  const [blockPop, setBlockPop] = useState<string | null>(null);
  const [alts, setAlts] = useState<AltRes[] | null>(null);
  const [altErr, setAltErr] = useState("");
  // cards already in the library that look like these links
  const [sim, setSim] = useState<Match[]>([]);
  const [simFor, setSimFor] = useState("");
  const [simSkip, setSimSkip] = useState(false);
  const simBox = useRef<HTMLDivElement>(null);
  const linkKey = (s: string) => s.split(/\s+/).filter((x) => /^https?:\/\//i.test(x)).sort().join(" ");
  async function checkSimilar(text: string): Promise<Match[]> {
    const key = linkKey(text);
    if (!key) { setSim([]); setSimFor(""); return []; }
    if (key === simFor) return sim;
    const d = await fetch("/api/library/similar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links: key }) }).then((r) => r.json()).catch(() => ({}));
    const m: Match[] = d.matches || [];
    setSim(m); setSimFor(key); setSimSkip(false);
    return m;
  }
  useEffect(() => {
    const t = setTimeout(() => { checkSimilar(links); }, 900);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links]);
  const ytLinks = links.split(/\s+/).filter((x) => YT.test(x));
  const yt = /youtu/i.test(links);
  const sp = SP_MUSIC.test(links);
  const uploading = ups.some((u) => !u.pathname && !u.error);
  const done = ups.filter((u) => u.pathname);

  async function addFiles(list: FileList | File[]) {
    const files = [...list].filter((f) => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|wav|ogg|flac|mp4)$/i.test(f.name));
    if (!files.length) return setErr("אפשר להעלות רק קבצי שמע: MP3, M4A, WAV, OGG או FLAC.");
    setErr("");
    const { uploadFile } = await import("@/lib/upload-client");
    for (const f of files) {
      const key = Math.random().toString(36).slice(2);
      if (f.size > 100 * 1024 * 1024) { setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0, error: "גדול מ-100MB" }]); continue; }
      const ctl = new AbortController();
      setUps((u) => [...u, { key, name: f.name, size: f.size, pct: 0, ctl }]);
      const safe = f.name.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-80);
      uploadFile(`u/${uid}/${safe}`, f, {
        signal: ctl.signal,
        contentType: f.type || "audio/mpeg",
        onProgress: (p) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: p } : x))),
      })
        .then((b) => setUps((u) => u.map((x) => (x.key === key ? { ...x, pct: 100, pathname: b.pathname } : x))))
        .catch((e) => setUps((u) => u.map((x) => (x.key === key ? { ...x, error: ctl.signal.aborted ? "בוטל" : "ההעלאה נכשלה" } : x))));
    }
  }
  const removeUp = (key: string) => setUps((u) => { u.find((x) => x.key === key)?.ctl?.abort(); return u.filter((x) => x.key !== key); });

  async function go(force = false) {
    if (!force && ytLinks.length) { setYtPop("ask"); return; }
    // Spotify music can't be downloaded: leave those links out instead of letting the attempt fail
    const keep = links.split(/\s+/).filter((x) => x && !SP_MUSIC.test(x));
    if (!keep.length && !done.length) return setErr("קישורים לשירים, אלבומים ופלייליסטים מ-Spotify לא יעבדו: הם מוגנים בהגנת העתקה. פודקאסטים מ-Spotify כן עובדים, ומוזיקה שיש לכם אפשר להעלות כקבצים.");
    // first time: if the library already has it, say so instead of building it again
    if (!simSkip && !done.length && linkKey(links) !== simFor) {
      setBusy(true);
      const m = await checkSimilar(links);
      if (m.length) { setBusy(false); setYtPop(null); setTimeout(() => simBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50); setSimSkip(true); return; }
    }
    setYtPop(null); setErr(""); setBusy(true);
    const files = done.map((u) => ({ pathname: u.pathname, name: u.name, size: u.size }));
    const r = await fetch("/api/jobs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links: keep.join("\n"), files }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setBusy(false); if (d.blocked) return setBlockPop(d.error); return setErr(d.error || "משהו השתבש"); }
    location.href = `/jobs/${d.id}`;
  }
  async function searchAlts() {
    setYtPop("search"); setAlts(null); setAltErr("");
    const r = await fetch("/api/alternatives", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ links: ytLinks.join("\n") }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setAltErr(d.error || "החיפוש נכשל");
    setAlts(d.results || []);
  }
  /** Puts the chosen source in place of the YouTube link. */
  function useAlt(ytUrl: string, a: Alt) {
    if (a.kind === "library") { window.open(a.link, "_blank"); return; }
    setLinks((l) => l.split("\n").map((line) => (line.trim() === ytUrl ? a.link : line)).join("\n"));
    setAlts((x) => (x || []).filter((r) => r.url !== ytUrl));
  }
  const left = (alts || []).length;

  return (
    <div className="wrap">
      {blockPop && (
        <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="blk-t" onClick={(e) => { if (e.target === e.currentTarget) setBlockPop(null); }}>
          <div className="modalbox" style={{ textAlign: "center", width: "min(440px, 100%)" }}>
            <h3 id="blk-t" style={{ justifyContent: "center" }}><Ico n="warn" size={28} />אי אפשר להשתמש בתוכן הזה</h3>
            <p>{blockPop}</p>
            <p className="muted small">אפשר להסיר את הקישור ולנסות עם תוכן אחר.</p>
            <button className="btn primary" data-esc onClick={() => setBlockPop(null)}>הבנתי</button>
          </div>
        </div>
      )}
      {ytPop && (
        <div className="modal" role="dialog" aria-modal="true" onClick={(e) => { if (e.target === e.currentTarget) setYtPop(null); }}>
          <div className="modalbox">
            <button className="x" onClick={() => setYtPop(null)} aria-label="סגירה"><Ico n="x" /></button>
            {ytPop === "ask" && <>
              <h3><Ico n="play" />את התוכן מיוטיוב אי אפשר להוריד דרך האתר</h3>
              <p className="muted small">התנאים של יוטיוב לא מאפשרים להוריד את התוכן. {ytLinks.length > 1 ? `יש כאן ${ytLinks.length} קישורים מיוטיוב.` : ""} {local ? "יש שתי דרכים להמשיך:" : "אפשר לחפש את אותו תוכן במקורות שמאפשרים הורדה:"}</p>
              <div className="choices">
                <button className="choice" onClick={searchAlts}>
                  <b><Ico n="search" />לחפש במקורות אחרים</b>
                  <span>נחפש את אותו תוכן בפודקאסטים ובספרייה, במקורות שמאפשרים הורדה. עובד גם מהטלפון.</span>
                </button>
                {local && <button className="choice" onClick={() => setYtPop("local")}>
                  <b><Ico n="laptop" />להוריד מקומית</b>
                  <span>תוכנה קטנה שרצה על המחשב שלכם ומורידה משם. צריך מחשב Windows. התוכן נשאר רק אצלכם.</span>
                </button>}
              </div>
            </>}
            {ytPop === "local" && local && <>
              <h3><Ico n="laptop" />הורדה מקומית</h3>
              <ol className="howto">
                <li>ממשיכים ליצירת הכרטיס. בעמוד הבא יופיע כפתור <b>"⬇️ הורדת העוזר"</b>.</li>
                <li>מורידים את הקובץ במחשב Windows ולוחצים עליו לחיצה כפולה. אם Windows שואל, בוחרים "הפעל בכל זאת".</li>
                <li>נפתח חלון שחור קטן. משאירים אותו פתוח, והעמוד באתר יראה "העוזר מחובר" ויתחיל להוריד.</li>
                <li>כשהכל עלה ל-Yoto אפשר לסגור את החלון. בפעם הבאה אותו קובץ עובד שוב.</li>
              </ol>
              <p className="muted small"><Ico n="lock" />ההורדה נעשית מהמחשב שלכם, לשימוש שלכם. כרטיסים מיוטיוב לא נכנסים לספרייה המשותפת.</p>
              <div className="row"><button className="btn primary" onClick={() => go(true)}>להמשיך →</button><button className="btn ghost" onClick={() => setYtPop("ask")}>חזרה</button></div>
            </>}
            {ytPop === "search" && <>
              <h3><Ico n="search" />חיפוש במקורות אחרים</h3>
              {altErr && <div className="err" role="alert">{altErr}</div>}
              {!alts && !altErr && <p className="muted"><span className="spin" role="img" aria-label="טוען" /> מחפשים בפודקאסטים ובספרייה…</p>}
              {alts && left === 0 && <div className="okbox small"><Ico n="check" />כל הקישורים מיוטיוב הוחלפו במקורות שאפשר להוריד מהם.</div>}
              {alts?.map((r) => (
                <div key={r.url} className="altgroup">
                  <p className="small"><b dir="auto">{r.title}</b>{r.author && <span className="muted"> · {r.author}</span>}</p>
                  {r.alts.length ? r.alts.map((a) => (
                    <div key={a.link} className="alt">
                      {a.art ? <img src={a.art} alt={`תמונה: ${a.title}`} /> : <span className="noart">{a.kind === "library" ? <Ico n="books" /> : <Ico n="mic" />}</span>}
                      <div><b dir="auto">{a.title}</b><span className="muted small" dir="auto">{a.show ? `${a.show} · ` : ""}{a.why}</span></div>
                      <button className="btn sm primary" onClick={() => useAlt(r.url, a)}>{a.kind === "library" ? "לספרייה ↗" : "להשתמש"}</button>
                    </div>
                  )) : <p className="muted small"><Ico n="sad" />לא מצאתי את זה במקור אחר. אפשר להוריד מקומית, או להסיר את הקישור.</p>}
                </div>
              ))}
              <div className="row" style={{ marginTop: 10 }}>
                {alts && left === 0 ? <button className="btn primary" onClick={() => go(true)}>מצאו לי את התוכן →</button>
                  : <button className="btn ghost" onClick={() => setYtPop("local")}><Ico n="laptop" />להוריד מקומית את מה שנשאר</button>}
                <button className="btn ghost" onClick={() => setYtPop(null)}>סגירה</button>
              </div>
            </>}
          </div>
        </div>
      )}
      <div className="steps">
        <div className="step now" aria-current="step"><div className="b">1</div>קישורים</div>
        <div className="step"><div className="b">2</div>איסוף</div>
        <div className="step"><div className="b">3</div>אישור</div>
        <div className="step"><div className="b">4</div>העלאה</div>
        <div className="step"><div className="b">5</div>מוכן</div>
      </div>
      <h1 className="ttl"><Px name="backpack" size={40} />מה נשים על הכרטיס?</h1>
      <p className="muted">הדביקו קישורים, כל קישור בשורה, או העלו קבצים מהמכשיר. אפשר לערבב.</p>
      {!yoto && <div className="note">לפני שמתחילים צריך לחבר את חשבון ה-Yoto. <a href="/api/yoto/connect?back=/new"><b>חיבור עכשיו</b></a></div>}
      <div className="panel">
        <label htmlFor="nw-links" style={{ marginTop: 0 }}><Ico n="link" />קישורים</label>
        <textarea id="nw-links" value={links} onChange={(e) => setLinks(e.target.value)} placeholder={"https://open.spotify.com/show/...\nhttps://podcasts.apple.com/...\nhttps://www.kan.org.il/content/kids/..."} />
        <div className="chips">
          <span><Ico n="mic" />פודקאסט: RSS, Spotify או Apple Podcasts</span><span><Ico n="book" />עמוד עם סיפורים להאזנה</span><span><Ico n="note" />קישור לקובץ MP3</span><span><Ico n="mic" />הקלטה שלכם</span>
        </div>
        {yt && <div className="note small"><Ico n="play" /><b>יוטיוב:</b> את התוכן אי אפשר להוריד דרך האתר. כשתמשיכו נציע לחפש אותו במקורות אחרים{local ? ", או להוריד אותו מקומית מהמחשב" : ""}. <button className="linkbtn" onClick={searchAlts}>לחפש עכשיו</button></div>}
        {sp && <div className="note small"><Ico n="headphones" />שירים, אלבומים ופלייליסטים מ-Spotify מוגנים בהגנת העתקה, ולכן אי אפשר להוריד אותם, והם לא ייכנסו. פודקאסטים מ-Spotify כן עובדים. מוזיקה שיש לכם אפשר להעלות כקבצים כאן למטה.</div>}

        <label><Ico n="folder" />קבצים מהמכשיר</label>
        <div className={`dropzone${over ? " over" : ""}${fill.cls}`} style={fill.style} role="button" tabIndex={0} onClick={() => pick.current?.click()}
          onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick.current?.click(); } }}
          onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); addFiles(e.dataTransfer.files); }}>
          <span className="uplbl">{fill.active ? <b>{fill.label}</b> : fill.done ? <b><Ico n="check" />הקבצים הועלו. אפשר להוסיף עוד</b> : <><b>גררו לכאן קבצי שמע</b>, או לחצו לבחירה מהמחשב או מהטלפון</>}
          <div className="muted small">MP3, M4A, WAV, OGG, FLAC · עד 100MB לקובץ · הקלטות שלכם, שירים שקניתם, סיפורים של סבתא 💛</div></span>
        </div>{fill.live}
        <label><Ico n="mic" />הקלטה</label>
        <p className="muted small" style={{ margin: "0 0 6px" }}>מקליטים ישר מהטלפון: סבא וסבתא מספרים סיפור, שיר לפני השינה, ברכה ליום הולדת.</p>
        <Recorder onFile={(f) => addFiles([f])} />
        <Grandma ups={ups} setUps={setUps} />
        <input ref={pick} type="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" multiple hidden onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ""; }} />
        {ups.length > 0 && (
          <ul className="tracks uplist">
            {ups.map((u) => (
              <li key={u.key}>
                <span>{u.error ? <Ico n="warn" /> : u.pathname ? <Ico n="check" /> : <Ico n="up" />}</span>
                <span className="t">{u.name}</span>
                <span className="dur">{u.error || (u.pathname ? MB(u.size) : `${Math.round(u.pct)}%`)}</span>
                {!u.pathname && !u.error && <div className="bar" style={{ width: 90 }}><i style={{ width: `${u.pct}%` }} /></div>}
                <button className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => removeUp(u.key)} aria-label={`להסיר את ${u.name}`}><Ico n="x" /></button>
              </li>
            ))}
          </ul>
        )}
        <p className="muted small"><Ico n="lock" />הקבצים נשמרים באחסון פרטי, ונמחקים מיד אחרי שהם עולים ל-Yoto.</p>
        {err && <div className="err" role="alert">{err}</div>}
        {sim.length > 0 && <div ref={simBox}><Similar matches={sim} where="new" /></div>}
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary big" onClick={() => go()} disabled={busy || uploading || (!links.trim() && !done.length) || !yoto}>
            {busy ? <span className="spin" role="img" aria-label="טוען" /> : uploading ? "מחכים שההעלאה תסתיים…" : sim.length ? "ליצור כרטיס משלי בכל זאת →" : "מצאו לי את התוכן →"}
          </button>
          <a className="btn ghost" href="/home">ביטול</a>
        </div>
      </div>
      <p className="muted small" style={{ marginTop: 16 }}>שום דבר לא עולה ל-Yoto לפני שתאשרו את רשימת הרצועות.</p>
    </div>
  );
}

type Rec = { id: string; title: string; from: string; size: number; at: string; pathname: string };

/** 📨 A link for grandma and grandpa to record from their own phone, and the recordings they sent. */
function Grandma({ ups, setUps }: { ups: Up[]; setUps: (f: (u: Up[]) => Up[]) => void }) {
  const [recs, setRecs] = useState<Rec[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = () => fetch("/api/invites").then((r) => r.json()).then((d) => {
    const list: Rec[] = d.recordings || [];
    setRecs(list);
    // new recordings go straight into the card; they can be taken out like any file
    setUps((u) => [...u, ...list.filter((r) => !u.some((x) => x.pathname === r.pathname)).map((r) => ({ key: `rec-${r.id}`, name: r.title, size: r.size, pct: 100, pathname: r.pathname }))]);
  }).catch(() => {});
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  async function invite() {
    setBusy(true); setMsg("");
    const r = await fetch("/api/invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setMsg(d.error || "משהו השתבש");
    const text = "היי! הכנתי לך קישור להקליט סיפור לילדים, ישר מהטלפון. ההקלטה תגיע אליי, ואכניס אותה לכרטיס בנגן שלהם 💛";
    try { if (navigator.share) { await navigator.share({ title: "הקלטת סיפור לילדים", text, url: d.url }); setMsg("✅ הקישור נשלח. כשתגיע הקלטה, היא תחכה לכם כאן."); return; } } catch (x: any) { if (x?.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(d.url); } catch {}
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${d.url}`)}`, "_blank", "noopener");
    setMsg("✅ הקישור הועתק. כשתגיע הקלטה, היא תחכה לכם כאן.");
  }
  async function dismiss(r: Rec, held = false) {
    if (!held && !await ask(`למחוק את ההקלטה "${r.title}"?`, { ok: "מחיקה", danger: true })) return;
    await fetch(`/api/invites/rec/${r.id}`, { method: "DELETE" });
    setRecs((l) => l.filter((x) => x.id !== r.id));
    setUps((u) => u.filter((x) => x.pathname !== r.pathname));
  }
  const inCard = (r: Rec) => ups.some((x) => x.pathname === r.pathname);
  return (
    <div className="grandma">
      <p className="small" style={{ margin: "10px 0 6px" }}><b>סבא וסבתא רחוקים?</b> שלחו להם קישור, והם יקליטו מהטלפון שלהם, בלי להירשם.</p>
      <button type="button" className="btn ghost" onClick={invite} disabled={busy}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : <><Ico n="send" />{"לבקש מהם להקליט"}</>}</button>
      {msg && <p className="small" style={{ margin: "6px 0 0" }}>{msg}</p>}
      {recs.length > 0 && (
        <div className="recs">
          <p className="small" style={{ margin: "12px 0 4px" }}><b>{recs.length === 1 ? <><Ico n="mic" />{"הקלטה שנשלחה אליכם, והיא כבר ברשימה:"}</> : <><Ico n="mic" />{`${recs.length} הקלטות שנשלחו אליכם, והן כבר ברשימה:`}</>}</b></p>
          <ul className="tracks uplist">
            {recs.map((r) => (
              <li key={r.id}>
                <span>{inCard(r) ? <Ico n="check" /> : <Ico n="pause" />}</span>
                <span className="t"><span translate="no">{r.title}</span>{r.from && <span className="muted small"> · <span translate="no">{r.from}</span></span>}</span>
                <audio controls aria-label="ההקלטה" preload="none" src={`/api/invites/rec/${r.id}`} style={{ height: 32, maxWidth: 180 }} />
                {!inCard(r) && <button type="button" className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => setUps((u) => [...u, { key: `rec-${r.id}`, name: r.title, size: r.size, pct: 100, pathname: r.pathname }])}><Ico n="plus" /></button>}
                <HoldButton className="btn ghost" label={`החזיקו למחיקת ההקלטה ${r.title}`} onTap={() => dismiss(r)} onDone={() => dismiss(r, true)}><Ico n="trash" /></HoldButton>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
