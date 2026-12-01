"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import FlipCard, { type CardData } from "./FlipCard";

type Source = { id: string; url: string; kind: string; status: string; label: string; error: string };
type Item = { id: string; source_id: string; pos: number; card_idx: number; title: string; kind: string; duration: number; bytes: number; included: boolean; status: string; error: string; icon: string | null };
type Card = { id: string; idx: number; title: string; status: string; error: string };
type View = { job: { id: string; title: string; status: string }; sources: Source[]; items: Item[]; cards: Card[] };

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
        <div key={n} className={`step ${i < at ? "done" : i === at ? "now" : ""}`}><div className="b">{i < at ? "✓" : i + 1}</div>{n}</div>
      ))}
    </div>
  );
}

function Helper({ online, needed }: { online: boolean; needed: string }) {
  return (
    <div className="panel helper">
      <div className="row between">
        <h3>▶️ העוזר ליוטיוב</h3>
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

function Review({ v, onDone }: { v: View; onDone: () => void }) {
  const labelOf = useMemo(() => Object.fromEntries(v.sources.map((s) => [s.id, (s.label || "").replace(/^פודקאסט:\s*/, "")])), [v.sources]);
  const [rows, setRows] = useState(() => v.items.filter((i) => i.status !== "skipped").map((i) => ({ ...i })));
  const [titles, setTitles] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const skipped = v.items.filter((i) => i.status === "skipped");
  const cards = useMemo(() => {
    const out: { items: typeof rows; secs: number }[] = [];
    let cur = { items: [] as typeof rows, secs: 0 };
    for (const r of rows.filter((x) => x.included)) {
      const s = est(r);
      if (cur.items.length && (cur.items.length >= LIM.tracks || cur.secs + s > LIM.seconds)) { out.push(cur); cur = { items: [], secs: 0 }; }
      cur.items.push(r); cur.secs += s;
    }
    if (cur.items.length) out.push(cur);
    return out;
  }, [rows]);
  const defTitle = (ci: number) => {
    const base = labelOf[cards[ci]?.items[0]?.source_id] || v.job.title || "הכרטיס שלי";
    const same = cards.filter((c) => labelOf[c.items[0]?.source_id] === labelOf[cards[ci]?.items[0]?.source_id]).length;
    const n = cards.slice(0, ci + 1).filter((c) => labelOf[c.items[0]?.source_id] === labelOf[cards[ci]?.items[0]?.source_id]).length;
    return (same > 1 ? `${base} ${n}` : base).slice(0, 60);
  };
  const excluded = rows.filter((r) => !r.included);
  const set = (id: string, patch: Partial<Item>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  async function approve() {
    setBusy(true); setErr("");
    const body = { cards: cards.map((c, ci) => ({ title: titles[ci] ?? defTitle(ci), items: c.items.map((i) => ({ id: i.id, title: i.title })) })) };
    const r = await fetch(`/api/jobs/${v.job.id}/approve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) return setErr(d.error || "האישור נכשל");
    onDone();
  }
  return (
    <>
      <h1>בדיקה ואישור</h1>
      <p className="muted">מצאנו {rows.length} רצועות. זה ייתן <b>{cards.length} {cards.length === 1 ? "כרטיס" : "כרטיסים"}</b>. כרטיס מחזיק עד 5 שעות ו-100 רצועות. אפשר לשנות שמות, להוריד רצועות או להחזיר אותן.</p>
      {cards.map((c, ci) => (
        <div className="panel" key={ci}>
          <div className="row between">
            <div style={{ flex: 1, minWidth: 220 }}>
              <label style={{ marginTop: 0 }}>שם הכרטיס {cards.length > 1 ? ci + 1 : ""}</label>
              <input type="text" value={titles[ci] ?? defTitle(ci)} onChange={(e) => setTitles({ ...titles, [ci]: e.target.value })} />
            </div>
            <span className="pill">{c.items.length} רצועות · {fmt(c.secs)}</span>
          </div>
          <ul className="tracks" style={{ marginTop: 10 }}>
            {c.items.map((r, i) => (
              <li key={r.id}>
                <span className="num">{i + 1}</span>
                <input type="text" value={r.title} onChange={(e) => set(r.id, { title: e.target.value })} />
                <span className="dur">{r.duration ? fmt(r.duration) : "~" + fmt(est(r))}</span>
                {r.kind === "youtube" && <span className="pill">▶️</span>}
                <button className="btn ghost" style={{ padding: "4px 10px" }} title="להוריד מהכרטיס" onClick={() => set(r.id, { included: false })}>✕</button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {excluded.length > 0 && (
        <details className="panel">
          <summary><b>{excluded.length} רצועות שלא נכנסו</b> <span className="muted small">(לחצו כדי לראות ולהחזיר)</span></summary>
          <ul className="tracks">
            {excluded.map((r) => (
              <li key={r.id}><span className="t">{r.title}</span><span className="dur">{fmt(est(r))}</span>
                <button className="btn ghost" style={{ padding: "4px 10px" }} onClick={() => set(r.id, { included: true })}>+ הוספה</button></li>
            ))}
          </ul>
        </details>
      )}
      {skipped.length > 0 && <p className="muted small">דילגנו על {skipped.length} רצועות ארוכות משעה. Yoto לא מקבל רצועה אחת ארוכה מזה.</p>}
      {err && <div className="err">{err}</div>}
      <div className="row" style={{ marginTop: 16 }}>
        <button className="btn primary big" onClick={approve} disabled={busy || !cards.length}>{busy ? <span className="spin" /> : `מאשרים, ליצור ${cards.length === 1 ? "את הכרטיס" : `${cards.length} כרטיסים`} ✓`}</button>
        <button className="btn ghost" onClick={async () => { await fetch(`/api/jobs/${v.job.id}`, { method: "DELETE" }); location.href = "/home"; }}>ביטול</button>
      </div>
    </>
  );
}

export default function JobView({ id }: { id: string }) {
  const [v, setV] = useState<View | null>(null);
  const [helperOnline, setHelperOnline] = useState(false);
  const [done, setDone] = useState<CardData[]>([]);
  const [missing, setMissing] = useState(false);
  const reviewing = useRef(false);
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
  if (!v) return <div className="wrap"><span className="spin" /></div>;
  const st = v.job.status;
  reviewing.current = st === "review";
  const at = st === "resolving" ? 1 : st === "review" ? 2 : st === "done" ? 5 : 3;
  const inc = v.items.filter((i) => i.included);
  const ready = inc.filter((i) => i.status === "ready").length;
  const failed = inc.filter((i) => i.status === "error").length;
  const ytOpen = st === "resolving" ? v.sources.filter((s) => s.kind === "youtube" && ["needs_helper", "listing"].includes(s.status)).length : inc.filter((i) => i.kind === "youtube" && !["ready", "error"].includes(i.status)).length;

  return (
    <div className="wrap">
      <Steps at={at} />
      {st === "needs_yoto" && (
        <div className="err">החיבור ל-Yoto פג. <a href={`/api/yoto/connect?back=/jobs/${id}`}><b>לחצו כאן כדי להתחבר מחדש</b></a>, וההעלאה תמשיך מאיפה שעצרה.</div>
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
                  {["pending", "resolving", "listing"].includes(s.status) && <span className="pill run"><span className="spin" /> בודק…</span>}
                  {s.status === "needs_helper" && <span className="pill wait">ממתין לעוזר ▶️</span>}
                  {s.status === "error" && <span className="pill bad" title={s.error}>לא נמצא</span>}
                </li>
              ))}
            </ul>
            {v.sources.filter((s) => s.status === "error").map((s) => <div key={s.id} className="note small"><b dir="ltr">{s.url}</b><br />{s.error}</div>)}
          </div>
          {ytOpen > 0 && <Helper online={helperOnline} needed="כדי לקרוא את רשימת הסרטונים." />}
        </>
      )}
      {st === "empty" && (
        <div className="panel">
          <h2 style={{ marginTop: 0 }}>לא מצאנו קבצי שמע בקישורים האלה</h2>
          {v.sources.map((s) => <div key={s.id} className="note small"><b dir="ltr">{s.url}</b><br />{s.error}</div>)}
          <a className="btn primary" href="/new">לנסות קישור אחר</a>
        </div>
      )}
      {st === "review" && <Review v={v} onDone={() => { reviewing.current = false; load(); }} />}
      {(st === "processing" || st === "needs_yoto" || st === "done") && (
        <>
          <h1>{st === "done" ? "הכרטיס מוכן! 🎉" : "מעלים ל-Yoto ומעצבים…"}</h1>
          {st !== "done" && <p className="muted">אפשר לסגור את הדף ולחזור אחר כך. העבודה ממשיכה ברקע{ytOpen ? ", חוץ מהורדות היוטיוב שצריכות את העוזר במחשב" : ""}.</p>}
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
              <h3>{done.length === 1 ? "הכרטיס שלכם" : "הכרטיסים שלכם"}</h3>
              <p className="muted small">לחצו על הכרטיס כדי להפוך אותו ולראות את הרשימה.</p>
              <div className="gallery" style={{ marginTop: 10 }}>{done.map((c) => <FlipCard key={c.id} card={c} />)}</div>
              <div className="okbox small" style={{ marginTop: 16 }}>
                <b>איך שמים אותו על כרטיס פיזי:</b> באפליקציית Yoto בטלפון ← <b>Library</b> ← בוחרים את הכרטיס ← <b>Link to card</b> ומצמידים כרטיס ריק לנגן. אפשר גם לנגן אותו ישר מהאפליקציה, בלי כרטיס.
              </div>
            </div>
          )}
          {v.cards.map((c) => {
            const its = inc.filter((i) => i.card_idx === c.idx);
            if (c.status === "done" && !its.some((i) => i.status === "error")) return null;
            return (
              <div className="panel" key={c.id}>
                <div className="row between"><h3>{c.title}</h3>
                  <span className={`pill ${c.status === "done" ? "ok" : c.status === "error" ? "bad" : "run"}`}>{c.status === "building" ? <><span className="spin" /> מצייר ויוצר…</> : c.status === "done" ? "נוצר ✓" : c.status === "error" ? "נכשל" : `${its.filter((i) => i.status === "ready").length}/${its.length}`}</span>
                </div>
                <ul className="tracks">
                  {its.map((i, n) => {
                    const [t, cls] = ITEM_STATUS[i.status] || [i.status, ""];
                    return (
                      <li key={i.id}>
                        <span className="num">{n + 1}</span><span className="t">{i.title}</span>
                        <span className={`pill ${cls}`} title={i.error || ""}>{cls === "run" && <span className="spin" />}{t}</span>
                      </li>
                    );
                  })}
                </ul>
                {its.filter((i) => i.status === "error").map((i) => <div key={i.id} className="note small"><b>{i.title}:</b> {i.error}</div>)}
              </div>
            );
          })}
          {failed > 0 && (
            <button className="btn ghost" onClick={async () => { await fetch(`/api/jobs/${id}/retry`, { method: "POST" }); load(); }}>🔁 לנסות שוב את מה שנכשל</button>
          )}
          <div className="row" style={{ marginTop: 18 }}><a className="btn ghost" href="/home">לכל הכרטיסים</a><a className="btn primary" href="/new">+ כרטיס נוסף</a></div>
        </>
      )}
    </div>
  );
}
