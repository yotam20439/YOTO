"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Loader from "./Loader";
import HelpPopup, { type Trouble } from "./HelpPopup";
import { NotifyButton } from "./AppBits";
import FlipCard, { type CardData } from "./FlipCard";
import IconPicker from "./IconPicker";
import CoverPicker, { type CoverChoice } from "./CoverPicker";
import Ico from "./Ico";
import Similar, { type Match } from "./Similar";
import { ask } from "./Dialog";

/** Library cards like this one, asked once per stage of the job. */
function JobSimilar({ jobId, where, onSkip, onFound }: { jobId: string; where: "job" | "empty"; onSkip?: () => void; onFound?: (n: number) => void }) {
  const [m, setM] = useState<Match[]>([]);
  const [hide, setHide] = useState(false);
  useEffect(() => {
    fetch("/api/library/similar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId }) })
      .then((r) => r.json()).then((d) => { setM(d.matches || []); onFound?.((d.matches || []).length); }).catch(() => onFound?.(0));
  }, [jobId, where]);
  if (hide) return null;
  return <Similar matches={m} where={where} onSkip={onSkip || (where === "job" ? () => setHide(true) : undefined)} skipLabel={where === "job" ? "לא תודה, ממשיכים ליצור כרטיס משלי" : undefined} />;
}

type Source = { id: string; url: string; kind: string; status: string; label: string; error: string; has_art?: boolean };
type Item = { id: string; source_id: string; pos: number; card_idx: number; title: string; kind: string; duration: number; bytes: number; included: boolean; status: string; error: string; icon: string | null };
type Card = { id: string; idx: number; title: string; status: string; error: string };
type View = { job: { id: string; title: string; status: string; auto?: boolean }; sources: Source[]; items: Item[]; cards: Card[] };

const LIM = { tracks: 100, seconds: 5 * 3600 - 120 };
const est = (i: { duration: number; bytes: number }) => i.duration || (i.bytes ? Math.round(i.bytes / 16000) : 300);
const fmt = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} שעות` : `${Math.max(1, Math.round(s / 60))} דק׳`);
const ITEM_STATUS: Record<string, [string, string]> = {
  pending: ["ממתין בתור", "wait"], waiting_helper: ["ממתין לעוזר במחשב", "wait"], downloading: ["העוזר מוריד…", "run"],
  uploading_local: ["העוזר מעלה…", "run"], uploading: ["מוריד ומעלה…", "run"], transcoding: ["Yoto ממיר…", "run"],
  ready: ["עלה ✓", "ok"], error: ["נכשל", "bad"], skipped: ["דולג", ""],
};

function Steps({ at }: { at: number }) {
  const names = ["קישורים", "איסוף התוכן", "בדיקה ואישור", "העלאה ועיצוב", "מוכן!"];
  return (
    <div className="steps">
      {names.map((n, i) => (
        <div key={n} className={`step ${i < at ? "done" : i === at ? "now" : ""}`}><div className="b">{i < at ? <Ico n="check" /> : i + 1}</div>{n}</div>
      ))}
    </div>
  );
}

function Helper({ online, needed }: { online: boolean; needed: string }) {
  return (
    <div className="panel helper">
      <div className="row between">
        <h3><Ico n="play" />העוזר ליוטיוב</h3>
        <span className="row small"><i className={`dotlive ${online ? "on" : ""}`} /> {online ? "העוזר מחובר ועובד" : "העוזר לא פועל כרגע"}</span>
      </div>
      <p className="small">{needed} יוטיוב לא מאפשר להוריד מהשרת, אז זה נעשה דרך עוזר קטן במחשב שלכם (Windows).</p>
      {online ? (
        <div className="okbox small">מעולה! אפשר להשאיר את החלון השחור של העוזר פתוח ולחכות. ההתקדמות תופיע כאן.</div>
      ) : (
        <ol className="howto small">
          <li><a className="btn primary" href="/api/helper/script" style={{ padding: "8px 14px" }}>⬇️ הורדת העוזר</a> (פעם אחת בלבד, אפשר להשתמש בו שוב בכל פעם)</li>
          <li>פתחו את תיקיית <b>הורדות</b> ולחצו לחיצה כפולה על <b>Yoto-Helper.cmd</b>.</li>
          <li>אם מופיע "Windows protected your PC", לחצו <b>More info</b> ואז <b>Run anyway</b>. בפעם הראשונה הוא מתקין כמה כלים, ו-Windows עשוי לבקש אישור. לחצו <b>כן</b>.</li>
          <li>השאירו את החלון פתוח. כאן יופיע "העוזר מחובר", וההורדות יתחילו לבד.</li>
        </ol>
      )}
    </div>
  );
}

type Group = { key: number; ids: string[]; title?: string; cover?: CoverChoice };

function Review({ v, onDone }: { v: View; onDone: () => void }) {
  const labelOf = useMemo(() => Object.fromEntries(v.sources.map((s) => [s.id, (s.label || "").replace(/^פודקאסט:\s*/, "")])), [v.sources]);
  const [rows, setRows] = useState(() => v.items.filter((i) => i.status !== "skipped").map((i) => ({ ...i })));
  const byId = useMemo(() => Object.fromEntries(rows.map((r) => [r.id, r])), [rows]);
  const nextKey = useRef(1);
  // Start from an automatic packing; after that every card is explicit and editable.
  const [groups, setGroups] = useState<Group[]>(() => {
    const out: Group[] = [];
    let cur: string[] = [], secs = 0;
    for (const r of rows.filter((x) => x.included)) {
      const sec = est(r);
      if (cur.length && (cur.length >= LIM.tracks || secs + sec > LIM.seconds)) { out.push({ key: nextKey.current++, ids: cur }); cur = []; secs = 0; }
      cur.push(r.id); secs += sec;
    }
    if (cur.length) out.push({ key: nextKey.current++, ids: cur });
    return out;
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [drag, setDrag] = useState<string | null>(null);
  const [icons, setIcons] = useState<Record<string, { ref: string; title: string }>>({});
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<string | null>(null);
  const iconOf = (id: string) => picked[id] || icons[id]?.ref;
  useEffect(() => {
    const t = setTimeout(() => {
      fetch("/api/icons/suggest", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cards: groups.map((g, gi) => ({ title: g.title ?? defTitle(gi), items: g.ids.map((id) => ({ id, title: byId[id].title })) })) }) })
        .then((r) => r.json()).then((d) => d.icons && setIcons(d.icons)).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
    // re-suggest when tracks move, get renamed or cards are renamed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(groups.map((g) => [g.title, g.ids])), JSON.stringify(rows.map((r) => r.title))]);
  const [over, setOver] = useState<{ g: number | "new"; i: number } | null>(null);
  const skipped = v.items.filter((i) => i.status === "skipped");
  const inCard = new Set(groups.flatMap((g) => g.ids));
  const excluded = rows.filter((r) => !inCard.has(r.id));
  const secsOf = (g: Group) => g.ids.reduce((n, id) => n + est(byId[id]), 0);
  const tooBig = (g: Group) => g.ids.length > LIM.tracks || secsOf(g) > LIM.seconds;
  const srcLabel = (g: Group) => labelOf[byId[g.ids[0]]?.source_id] || "";
  const defTitle = (gi: number) => {
    const base = srcLabel(groups[gi]) || v.job.title || "הכרטיס שלי";
    const same = groups.filter((g) => srcLabel(g) === srcLabel(groups[gi]));
    return (same.length > 1 ? `${base} ${same.indexOf(groups[gi]) + 1}` : base).slice(0, 60);
  };
  const setTitle = (key: number, title: string) => setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, title } : g)));
  const setCover = (key: number, cover: CoverChoice) => setGroups((gs) => gs.map((g) => (g.key === key ? { ...g, cover } : g)));
  const rename = (id: string, title: string) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, title } : r)));

  /** Moves a track to card `to` (a key, or "new") at position `at` (end if omitted). Empty cards disappear. */
  function move(id: string, to: number | "new", at?: number) {
    setGroups((gs0) => {
      let gs = gs0.map((g) => ({ ...g, ids: [...g.ids] }));
      const from = gs.find((g) => g.ids.includes(id));
      const fromIdx = from ? from.ids.indexOf(id) : -1;
      if (from) from.ids.splice(fromIdx, 1);
      let target = to === "new" ? undefined : gs.find((g) => g.key === to);
      if (!target) { target = { key: nextKey.current++, ids: [] }; gs.push(target); }
      let pos = at ?? target.ids.length;
      if (from === target && fromIdx > -1 && fromIdx < pos) pos--;
      target.ids.splice(Math.max(0, Math.min(pos, target.ids.length)), 0, id);
      gs = gs.filter((g) => g.ids.length);
      return gs;
    });
  }
  const remove = (id: string) => setGroups((gs) => gs.map((g) => ({ ...g, ids: g.ids.filter((x) => x !== id) })).filter((g) => g.ids.length));
  function addBack(id: string) {
    const fit = groups.find((g) => g.ids.length < LIM.tracks && secsOf(g) + est(byId[id]) <= LIM.seconds);
    move(id, fit ? fit.key : "new");
  }
  const dropProps = (g: number | "new", i: number) => ({
    onDragOver: (e: React.DragEvent) => { if (!drag) return; e.preventDefault(); e.dataTransfer.dropEffect = "move"; if (over?.g !== g || over?.i !== i) setOver({ g, i }); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); if (drag) move(drag, g, i); setDrag(null); setOver(null); },
  });
  const bad = groups.some(tooBig);
  // the podcast (with its own picture) that at least half of a card's tracks come from: the server gives that card its picture
  const artOf = (ids: string[]) => {
    const n = new Map<string, number>();
    for (const id of ids) { const sid = byId[id]?.source_id; if (sid && v.sources.find((s) => s.id === sid)?.has_art) n.set(sid, (n.get(sid) || 0) + 1); }
    const best = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
    return best && best[1] * 2 >= ids.length ? best[0] : undefined;
  };
  // cards left on "automatic", in order: the server gives each of them a different background
  const autoGroups = groups.filter((g) => !g.cover?.theme && !g.cover?.photo);
  const autoKeys = autoGroups.map((g) => g.key);
  const autoTitles = autoGroups.map((g) => g.title ?? defTitle(groups.indexOf(g)));

  const [share, setShare] = useState(false);
  const fromLib = !!(v.job as any).lib;
  const hasFiles = (v as any).sources?.some?.((x: any) => String(x.url || "").startsWith("blob:"));
  async function approve() {
    setBusy(true); setErr("");
    const body = { cards: groups.map((g, gi) => ({ title: (g.title ?? defTitle(gi)).trim() || defTitle(gi), theme: g.cover?.theme || undefined, photo: g.cover?.photo || undefined, items: g.ids.map((id) => ({ id, title: byId[id].title, icon: iconOf(id) })) })), share: share && !fromLib };
    const r = await fetch(`/api/jobs/${v.job.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "האישור נכשל");
    onDone();
  }
  return (
    <>
      <h1>בדיקה ואישור</h1>
      <JobSimilar jobId={v.job.id} where="job" />
      <p className="muted">מצאנו {rows.length} רצועות. זה ייתן <b>{groups.length} {groups.length === 1 ? "כרטיס" : "כרטיסים"}</b>. כרטיס מחזיק עד 5 שעות ו-100 רצועות.</p>
      <div className="note small dndtip"><Ico n="hand" />אפשר <b>לגרור רצועה</b> בעזרת הידית <b>⠿</b>, כדי לשנות את הסדר או להעביר אותה לכרטיס אחר. בטלפון משתמשים בכפתור <b><Ico n="swap" /></b>. לחיצה על <b>האייקון</b> פותחת בחירה מתוך ספריית האייקונים הרשמית של Yoto. אפשר גם לשנות שמות ולהוריד רצועות.</div>
      {groups.map((g, gi) => {
        const secs = secsOf(g);
        return (
          <div className={`panel dropcard${over?.g === g.key ? " over" : ""}`} key={g.key} {...dropProps(g.key, g.ids.length)}>
            <div className="row between">
              <div style={{ flex: 1, minWidth: 220 }}>
                <label htmlFor={`jb-${g.key}`} style={{ marginTop: 0 }}>שם הכרטיס {groups.length > 1 ? gi + 1 : ""}</label>
                <input id={`jb-${g.key}`} type="text" value={g.title ?? defTitle(gi)} onChange={(e) => setTitle(g.key, e.target.value)} />
              </div>
              <span className={`pill${tooBig(g) ? " bad" : ""}`}>{g.ids.length} רצועות · {fmt(secs)}{tooBig(g) ? " · יותר מדי!" : ""}</span>
            </div>
            <details className="coverbox">
              <summary><Ico n="palette" /><b>כריכה ורקע</b> <span className="muted small">{g.cover?.photo ? "· תמונה שלי" : g.cover?.theme ? "· נבחר ידנית" : "· אוטומטי: מתאים לתוכן ושונה משאר הכרטיסים"}</span></summary>
              <CoverPicker artSource={artOf(g.ids)} batch={autoTitles} slot={Math.max(0, autoKeys.indexOf(g.key))} title={g.title ?? defTitle(gi)} icons={g.ids.map(iconOf).filter(Boolean) as string[]} titles={g.ids.map((id) => byId[id].title)}
                value={g.cover || {}} onChange={(c) => setCover(g.key, c)} />
            </details>
            <ul className="tracks" style={{ marginTop: 10 }}>
              {g.ids.map((id, i) => {
                const r = byId[id];
                return (
                  <li key={id} className={`${drag === id ? "dragging" : ""}${over?.g === g.key && over.i === i && drag !== id ? " dropline" : ""}`}
                    {...dropProps(g.key, i)}>
                    <span className="handle" role="button" tabIndex={0} aria-label={`הזזת הרצועה ${r.title}: חץ למעלה או למטה`} onKeyDown={(e) => {
                const d = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0, el = e.currentTarget;
                if (!d) return;
                e.preventDefault();
                if (d < 0 && i > 0) move(id, g.key, i - 1); if (d > 0 && i < g.ids.length - 1) move(id, g.key, i + 2);
                setTimeout(() => el.focus(), 0);
              }} draggable title="גררו כדי להזיז" onDragStart={(e) => { setDrag(id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); }} onDragEnd={() => { setDrag(null); setOver(null); }}>⠿</span>
                    <span className="num">{i + 1}</span>
                    <button className={`icobtn${picked[id] ? " mine" : ""}`} title="לבחור אייקון אחר" aria-label={`לבחור אייקון אחר לרצועה ${r.title}`} onClick={() => setPicker(id)}>
                      {iconOf(id) ? <img src={`/api/img/icon/${encodeURIComponent(iconOf(id)!)}`} alt={`אייקון: ${r.title}`} /> : <span className="spin" role="img" aria-label="טוען" />}
                    </button>
                    <input type="text" aria-label={`שם רצועה ${i + 1}`} value={r.title} onChange={(e) => rename(id, e.target.value)} />
                    <span className="dur">{r.duration ? fmt(r.duration) : "~" + fmt(est(r))}</span>
                    {r.kind === "youtube" && <span className="pill"><Ico n="play" /></span>}
                    <label className="mover" title="העברה לכרטיס אחר"><Ico n="swap" />
                      <select aria-label="העברה לכרטיס אחר" value="" onChange={(e) => { const t = e.target.value; if (t) move(id, t === "new" ? "new" : Number(t)); }}>
                        <option value="">להעביר אל…</option>
                        {groups.map((o, oi) => o.key !== g.key && <option key={o.key} value={o.key}>כרטיס {oi + 1}: {(o.title ?? defTitle(oi)).slice(0, 30)}</option>)}
                        <option value="new">+ כרטיס חדש</option>
                      </select>
                    </label>
                    <button className="btn ghost" style={{ padding: "4px 10px" }} title="להוריד מהכרטיס" onClick={() => remove(id)}><Ico n="x" /></button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      <div className={`newcard${drag ? " show" : ""}${over?.g === "new" ? " over" : ""}`} {...dropProps("new", 0)}><Ico n="plus" />גררו לכאן כדי לפתוח כרטיס חדש</div>
      {excluded.length > 0 && (
        <details className="panel">
          <summary><b>{excluded.length} רצועות שלא נכנסו</b> <span className="muted small">(לחצו כדי לראות ולהחזיר)</span></summary>
          <ul className="tracks">
            {excluded.map((r) => (
              <li key={r.id}><span className="t">{r.title}</span><span className="dur">{fmt(est(r))}</span>
                <button className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => addBack(r.id)}>+ הוספה</button></li>
            ))}
          </ul>
        </details>
      )}
      {skipped.length > 0 && <p className="muted small">דילגנו על {skipped.length} רצועות ארוכות משעה. Yoto לא מקבל רצועה אחת ארוכה מזה.</p>}
      {bad && <div className="err" role="alert">יש כרטיס עם יותר מ-100 רצועות או יותר מ-5 שעות. העבירו חלק מהרצועות לכרטיס אחר או לכרטיס חדש.</div>}
      {err && <div className="err" role="alert">{err}</div>}
      {!fromLib && (
        <label className="sharecheck">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} />
          <span><b><Ico n="globe" />שתף כרטיס עם הקהילה</b><br /><span className="muted small">
            {hasFiles ? "רצועות שהעליתם מהמכשיר לא משותפות, ולכן כרטיס עם קבצים כאלה לא ייכנס לספרייה." : "כשהכרטיס יהיה מוכן, הוא ייכנס אוטומטית לספריית הכרטיסים המוכנים, וכל אחד יוכל להוסיף אותו ל-Yoto שלו. משותפים רק שמות, אייקונים, כריכה וקישורים. תמונה אישית לא משותפת, ואפשר להסתיר את הכרטיס מהספרייה בכל רגע."}
          </span></span>
        </label>
      )}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary big" onClick={approve} disabled={busy || !groups.length || bad}>{busy ? <span className="spin" role="img" aria-label="טוען" /> : `מאשרים, ליצור ${groups.length === 1 ? "את הכרטיס" : `${groups.length} כרטיסים`} ✓`}</button>
        <button className="btn ghost" onClick={async () => { await fetch(`/api/jobs/${v.job.id}`, { method: "DELETE" }); location.href = "/home"; }}>ביטול</button>
      </div>
      {picker && byId[picker] && (
        <IconPicker title={byId[picker].title} current={iconOf(picker)} onClose={() => setPicker(null)}
          onPick={(ref) => { setPicked((p) => ({ ...p, [picker]: ref })); setPicker(null); }} />
      )}
    </>
  );
}


/** Cancel a job that hasn't finished. Cards that already reached Yoto stay there. */
async function cancelJob(id: string, title: string) {
  if (!await ask(`לבטל את ההכנה של "${title || "כרטיס חדש"}"? כרטיסים שכבר הגיעו ל-Yoto יישארו.`)) return;
  await fetch(`/api/jobs/${id}`, { method: "DELETE" });
  location.href = "/home";
}

export default function JobView({ id }: { id: string }) {
  const simFound = useRef(-1);
  const [v, setV] = useState<View | null>(null);
  const [helperOnline, setHelperOnline] = useState(false);
  const [done, setDone] = useState<CardData[]>([]);
  const [missing, setMissing] = useState(false);
  const reviewing = useRef(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const progress = useRef({ sig: "", at: Date.now() });
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  async function load() {
    const r = await fetch(`/api/jobs/${id}`);
    if (r.status === 401) return (location.href = "/");
    if (r.status === 404) return setMissing(true);
    const d: View = await r.json();
    if (reviewing.current && d.job.status === "review") return;
    setV(d);
    if (d.job.status === "done" || d.cards.some((c) => c.status === "done")) {
      const c = await fetch("/api/cards").then((x) => x.json());
      setDone((c.cards || []).filter((x: any) => x.job_id === id));
    }
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 2500);
    const h = setInterval(() => fetch("/api/me").then((r) => r.json()).then((d) => setHelperOnline(!!d.helperOnline)).catch(() => {}), 5000);
    fetch("/api/me").then((r) => r.json()).then((d) => setHelperOnline(!!d.helperOnline)).catch(() => {});
    return () => { clearInterval(t); clearInterval(h); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (missing) return <div className="wrap"><div className="panel">הכרטיס הזה לא נמצא. <a href="/home">חזרה</a></div></div>;
  if (!v) return <Loader />;
  const st = v.job.status;
  reviewing.current = st === "review";
  const at = st === "resolving" ? 1 : st === "review" ? 2 : st === "done" ? 5 : 3;
  const inc = v.items.filter((i) => i.included);
  const ready = inc.filter((i) => i.status === "ready").length;
  const failed = inc.filter((i) => i.status === "error").length;
  // trouble: no files, failures once everything settled, or no progress for 15 minutes (unless waiting for the helper)
  const sig = `${st}|${v.items.map((i) => i.status).join(",")}|${v.cards.map((c) => c.status).join(",")}|${v.sources.map((s) => s.status).join(",")}`;
  if (progress.current.sig !== sig) progress.current = { sig, at: Date.now() };
  const settled = inc.length > 0 && inc.every((i) => ["ready", "error"].includes(i.status)) && !v.cards.some((c) => c.status === "building");
  const errs = [...new Set([...v.sources.filter((s) => s.status === "error").map((s) => s.error), ...inc.filter((i) => i.status === "error").map((i) => `${i.title}: ${i.error}`), ...v.cards.filter((c) => c.status === "error").map((c) => `${c.title}: ${c.error}`)].filter(Boolean))] as string[];
  const ytOpen = st === "resolving" ? v.sources.filter((s) => s.kind === "youtube" && ["needs_helper", "listing"].includes(s.status)).length : inc.filter((i) => i.kind === "youtube" && !["ready", "error"].includes(i.status)).length;

  const waitingHelper = ytOpen > 0;
  const stuck = ["resolving", "processing"].includes(st) && !waitingHelper && now - progress.current.at > 15 * 60_000;
  const reason: Trouble["reason"] | null = st === "empty" ? "empty" : (settled && failed > 0) || v.cards.some((c) => c.status === "error") ? "failed" : stuck ? "stuck" : null;
  const trouble: Trouble = { reason: reason || "failed", jobId: id, title: v.job.title, errors: errs };
  if (reason && !helpOpen) {
    const k = `ys_help_${id}_${reason}`;
    let seen = false;
    try { seen = !!localStorage.getItem(k); if (!seen) localStorage.setItem(k, "1"); } catch {}
    // when the link gave nothing, first see whether the library has it: then that is the answer, not the "write to me" popup
    if (!seen) {
      if (reason === "empty") { const t0 = Date.now(); const w = () => simFound.current === -1 && Date.now() - t0 < 8000 ? setTimeout(w, 300) : simFound.current > 0 ? null : setHelpOpen(true); setTimeout(w, 600); }
      else setTimeout(() => setHelpOpen(true), 600);
    }
  }

  return (
    <div className="wrap">
      <HelpPopup trouble={trouble} open={helpOpen} onClose={() => setHelpOpen(false)} />
      {reason && <p className="helpbar"><button className="linkbtn" onClick={() => setHelpOpen(true)}><Ico n="chat" />משהו לא עבד? כתבו לי</button></p>}
      <Steps at={at} />
      {st === "needs_yoto" && (
        <div className="err" role="alert">החיבור ל-Yoto פג. <a href={`/api/yoto/connect?back=/jobs/${id}`}><b>לחצו כאן כדי להתחבר מחדש</b></a>, וההעלאה תמשיך מאיפה שעצרה.</div>
      )}
      {st === "resolving" && (
        <>
          <h1>אוספים את התוכן…</h1>
          <p className="muted">קוראים את הקישורים ומחפשים את קבצי השמע. זה לוקח בדרך כלל כמה שניות עד דקה.</p>
          <div className="panel">
            <ul className="tracks">
              {v.sources.map((s) => (
                <li key={s.id}>
                  <span className="t" dir="ltr" style={{ textAlign: "left" }}>{s.label || s.url}</span>
                  {s.status === "ready" && <span className="pill ok">נמצאו {v.items.filter((i) => i.source_id === s.id).length} רצועות</span>}
                  {["pending", "resolving", "listing"].includes(s.status) && <span className="pill run"><span className="spin" role="img" aria-label="טוען" /> בודק…</span>}
                  {s.status === "needs_helper" && <span className="pill wait">ממתין לעוזר ▶️</span>}
                  {s.status === "error" && <span className="pill bad" title={s.error}>לא נמצא</span>}
                </li>
              ))}
            </ul>
            {v.sources.filter((s) => s.status === "error").map((s) => <div key={s.id} className="note small"><b dir="ltr">{s.url}</b><br />{s.error}</div>)}
          </div>
          {ytOpen > 0 && <Helper online={helperOnline} needed="כדי לקרוא את רשימת הסרטונים." />}
          <p className="small" style={{ textAlign: "center" }}><button className="linkbtn" onClick={() => cancelJob(v.job.id, v.job.title)}><Ico n="x" />ביטול ההכנה</button></p>
        </>
      )}
      {st === "empty" && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>לא מצאנו קבצי שמע בקישורים האלה</h2>
          {v.sources.map((s) => <div key={s.id} className="note small"><b dir="ltr">{s.url}</b><br />{s.error}</div>)}
          <JobSimilar jobId={v.job.id} where="empty" onFound={(n) => { simFound.current = n; }} />
          <p className="small"><a href="/library"><Ico n="books" />או חפשו בספרייה: יש בה כרטיסים מוכנים שמוסיפים בלחיצה</a></p>
          <a className="btn primary" href="/new">לנסות קישור אחר</a>
        </div>
      )}
      {st === "review" && <Review v={v} onDone={() => { reviewing.current = false; load(); }} />}
      {st === "review" && <p className="muted small">טיוטה שלא נפתחת 14 יום נמחקת אוטומטית, יחד עם הקבצים שהעליתם אליה. כרטיסים שכבר ב-Yoto לא נמחקים.</p>}
      {(st === "processing" || st === "needs_yoto" || st === "done") && (
        <>
          <h1>{st === "done" ? "הכרטיס מוכן! 🎉" : "מעלים ל-Yoto ומעצבים…"}</h1>
          {v.job.auto && <div className="note small"><Ico n="bolt" />הקישור היה קצר, אז דילגנו על שלב הבחירה והכרטיס נבנה ישר. אפשר לשנות שם, אייקונים ורקע אחר כך, בעמוד הכרטיס.</div>}
          {st !== "done" && <p className="muted">אפשר לסגור את הדף ולחזור אחר כך. העבודה ממשיכה ברקע{ytOpen ? ", חוץ מהורדות היוטיוב שצריכות את העוזר במחשב" : ""}.</p>}
          {st !== "done" && <NotifyButton />}
          {st !== "done" && <p className="small" style={{ textAlign: "center" }}><button className="linkbtn" onClick={() => cancelJob(v.job.id, v.job.title)}><Ico n="x" />ביטול ההכנה</button></p>}
          {st !== "done" && (
            <div className="panel">
              <div className="row between"><b>{ready} מתוך {inc.length} רצועות עלו</b>{failed > 0 && <span className="pill bad">{failed} נכשלו</span>}</div>
              <div className="bar" style={{ marginTop: 10 }}><i style={{ width: `${inc.length ? Math.round((100 * ready) / inc.length) : 0}%` }} /></div>
              <p className="muted small" style={{ marginTop: 8 }}>כשכל הרצועות של כרטיס עולות, אנחנו מציירים אייקונים וכריכה ויוצרים את הכרטיס ב-Yoto.</p>
            </div>
          )}
          {ytOpen > 0 && st !== "done" && <Helper online={helperOnline} needed={`${ytOpen} רצועות מיוטיוב מחכות להורדה.`} />}
          {done.length > 0 && (
            <div className="panel">
              <h2 className="h3">{done.length === 1 ? "הכרטיס שלכם" : "הכרטיסים שלכם"}</h2>
              <p className="muted small">לחצו על הכרטיס כדי להפוך אותו ולראות את הרשימה.</p>
              <div className="gallery" style={{ marginTop: 10 }}>{done.map((c) => <FlipCard key={c.id} card={c} />)}</div>
              <div className="okbox small" style={{ marginTop: 16 }}>
                <b>איך שמים אותו על כרטיס פיזי:</b> באפליקציית Yoto בטלפון ← <b>Library</b> ← בוחרים את הכרטיס ← <b>Link to card</b> ומצמידים כרטיס ריק לנגן. אפשר גם לנגן אותו ישר מהאפליקציה, בלי כרטיס.
              </div>
              <TellFriend />
            </div>
          )}
          {v.cards.map((c) => {
            const its = inc.filter((i) => i.card_idx === c.idx);
            if (c.status === "done" && !its.some((i) => i.status === "error")) return null;
            return (
              <div className="panel" key={c.id}>
                <div className="row between"><h3>{c.title}</h3>
                  <span className={`pill ${c.status === "done" ? "ok" : c.status === "error" ? "bad" : "run"}`}>{c.status === "building" ? <><span className="spin" role="img" aria-label="טוען" /> מצייר ויוצר…</> : c.status === "done" ? "נוצר ✓" : c.status === "error" ? "נכשל" : `${its.filter((i) => i.status === "ready").length}/${its.length}`}</span>
                </div>
                <ul className="tracks">
                  {its.map((i, n) => {
                    const [t, cls] = ITEM_STATUS[i.status] || [i.status, ""];
                    return (
                      <li key={i.id}>
                        <span className="num">{n + 1}</span><span className="t">{i.title}</span>
                        <span className={`pill ${cls}`} title={i.error || ""}>{cls === "run" && <span className="spin" role="img" aria-label="טוען" />}{t}</span>
                      </li>
                    );
                  })}
                </ul>
                {its.filter((i) => i.status === "error").map((i) => <div key={i.id} className="note small"><b>{i.title}:</b> {i.error}</div>)}
              </div>
            );
          })}
          {failed > 0 && (
            <button className="btn ghost" onClick={async () => { await fetch(`/api/jobs/${id}/retry`, { method: "POST" }); load(); }}><Ico n="refresh" />לנסות שוב את מה שנכשל</button>
          )}
          <div className="row" style={{ marginTop: 18 }}><a className="btn ghost" href="/home">לכל הכרטיסים</a><a className="btn primary" href="/new">+ כרטיס נוסף</a></div>
        </>
      )}
    </div>
  );
}

/** After a card is made: pass the site on to other parents (WhatsApp, or the phone's share sheet). */
function TellFriend() {
  const [support, setSupport] = useState(false);
  useEffect(() => { fetch("/api/support").then((r) => r.json()).then((d) => setSupport(!!d.on)).catch(() => {}); }, []);
  const url = `${typeof location !== "undefined" ? location.origin : ""}/?from=friend`;
  const text = `גיליתי אתר שהופך פודקאסטים, שירים וסיפורים לכרטיסי Yoto, בחינם 🎧 ${url}`;
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: "Myostudio", text: text.replace(` ${url}`, ""), url }); return; } } catch { return; }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
  };
  return (
    <div className="note small" style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <span style={{ flex: 1, minWidth: 180 }}><b>מכירים עוד הורים עם Yoto?</b> שלחו להם את האתר, גם להם זה בחינם.</span>
      <button type="button" className="btn ghost small" onClick={share}><Ico n="whatsapp" />לשלוח לחברים</button>
      {support && <span className="muted" style={{ flexBasis: "100%" }}>האתר עזר לכם? <a href="/support">אפשר גם לתמוך בו ←</a></span>}
    </div>
  );
}

