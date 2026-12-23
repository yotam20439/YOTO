"use client";
import { useEffect, useMemo, useState } from "react";
import Ico from "./Ico";
import Loader from "./Loader";

type T = { id: string; title: string; duration: number; icon: string | null };
type C = { id: string; title: string; tracks: T[] };
type Pick = T & { from: string };

const mins = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} שעות` : `${Math.max(1, Math.round(s / 60))} דק׳`);

/** Picks tracks from my cards, puts them in order, and makes one new card of them. */
export default function MixView() {
  const [cards, setCards] = useState<C[] | null>(null);
  const [max, setMax] = useState(100);
  const [yoto, setYoto] = useState(true);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/mix").then((r) => (r.status === 401 ? (location.href = "/?next=/mix") : r.json())).then((d) => {
      if (!d) return;
      setCards(d.cards || []); setMax(d.max || 100); setYoto(d.yoto !== false);
    });
  }, []);

  const chosen = useMemo(() => new Set(picks.map((p) => p.id)), [picks]);
  const total = picks.reduce((a, p) => a + p.duration, 0);
  const shown = (cards || []).filter((c) => !filter.trim() || c.title.includes(filter.trim()) || c.tracks.some((t) => t.title.includes(filter.trim())));

  const add = (c: C, t: T) => setPicks((l) => (l.some((p) => p.id === t.id) || l.length >= max ? l : [...l, { ...t, from: c.title }]));
  const addAll = (c: C) => setPicks((l) => { const out = [...l]; for (const t of c.tracks) if (!out.some((p) => p.id === t.id) && out.length < max) out.push({ ...t, from: c.title }); return out; });
  const remove = (id: string) => setPicks((l) => l.filter((p) => p.id !== id));
  const move = (i: number, d: number) => setPicks((l) => { const j = i + d; if (j < 0 || j >= l.length) return l; const o = [...l]; [o[i], o[j]] = [o[j], o[i]]; return o; });

  const create = async () => {
    setErr(""); setBusy(true);
    try {
      const r = await fetch("/api/mix", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ title, items: picks.map((p) => p.id) }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "יצירת המיקס נכשלה");
      setDone(d.id);
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };

  if (!cards) return <Loader />;
  if (done) return (
    <div className="wrap" style={{ maxWidth: 640 }}>
      <div className="okbox"><Ico n="check" />המיקס "{title}" מוכן ונמצא ב-Yoto שלכם, עם {picks.length} רצועות.</div>
      <div className="row" style={{ marginTop: 14 }}>
        <a className="btn primary" href={`/cards/${done}`}><Ico n="pencil" />לכרטיס</a>
        <a className="btn ghost" href="/home#mycards">לכרטיסים שלי</a>
        <button className="btn ghost" onClick={() => { setDone(null); setPicks([]); setTitle(""); }}>מיקס נוסף</button>
      </div>
    </div>
  );

  return (
    <div className="wrap mixview">
      <h1 className="ttl"><Ico n="swap" size={34} />מיקס: כרטיס אחד מכמה כרטיסים</h1>
      <p className="muted">בוחרים רצועות מהכרטיסים שלכם, למשל סיפור מכרטיס אחד ושיר ערש מאחר, מסדרים, ונוצר כרטיס חדש ב-Yoto. שום קובץ לא מועלה מחדש, והכרטיסים המקוריים לא משתנים. מיקסים נשארים פרטיים ולא נכנסים לספרייה.</p>
      {!yoto && <div className="note"><Ico n="warn" />צריך לחבר את חשבון ה-Yoto כדי ליצור מיקס. <a href="/home">לדף הבית ←</a></div>}
      {cards.length === 0 ? (
        <div className="panel"><p>עוד אין לכם כרטיסים שאפשר לערבב מהם. <a href="/new">יוצרים כרטיס ראשון ←</a></p></div>
      ) : (
        <div className="mixgrid">
          <div className="panel mixsrc">
            <div className="row between"><h2 className="h3" style={{ margin: 0 }}><Ico n="chest" />הכרטיסים שלי</h2>
              <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="חיפוש כרטיס או רצועה" aria-label="חיפוש כרטיס או רצועה" style={{ maxWidth: 210 }} /></div>
            {shown.map((c) => {
              const isOpen = open === c.id || (!!filter.trim() && c.tracks.some((t) => t.title.includes(filter.trim())));
              const inMix = c.tracks.filter((t) => chosen.has(t.id)).length;
              return (
                <div key={c.id} className="mixcard">
                  <button className="mixhead" onClick={() => setOpen(isOpen && open === c.id ? null : c.id)} aria-expanded={isOpen}>
                    <b>{c.title}</b><span className="muted small">{c.tracks.length} רצועות{inMix ? ` · ${inMix} במיקס` : ""}</span><span aria-hidden>{isOpen ? "▴" : "▾"}</span>
                  </button>
                  {isOpen && (
                    <div className="mixtracks">
                      <button className="btn ghost small" onClick={() => addAll(c)}><Ico n="plus" />כל הרצועות</button>
                      {c.tracks.filter((t) => !filter.trim() || c.title.includes(filter.trim()) || t.title.includes(filter.trim())).map((t) => (
                        <div key={t.id} className={`mixrow${chosen.has(t.id) ? " on" : ""}`}>
                          <span className="mixt">{t.title}</span><span className="muted small">{mins(t.duration)}</span>
                          {chosen.has(t.id)
                            ? <button className="icobtn" title="להוציא מהמיקס" onClick={() => remove(t.id)}><Ico n="check" /></button>
                            : <button className="icobtn" title="להוסיף למיקס" onClick={() => add(c, t)} disabled={picks.length >= max}><Ico n="plus" /></button>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <div className="panel mixout">
            <h2 className="h3" style={{ marginTop: 0 }}><Ico n="headphones" />המיקס</h2>
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="שם למיקס" placeholder="שם למיקס, למשל: לפני השינה של נועה" maxLength={80} />
            <p className="muted small" style={{ margin: "8px 0" }}>{picks.length ? `${picks.length} רצועות · ${mins(total)}` : "עוד לא נבחרו רצועות. לוחצים על + ליד רצועה."}{picks.length >= max ? ` · הגעתם למקסימום (${max})` : ""}</p>
            {picks.map((p, i) => (
              <div key={p.id} className="mixrow on">
                <span className="num">{i + 1}</span>
                <span className="mixt">{p.title}<span className="muted small"> · {p.from}</span></span>
                <button className="icobtn" title="למעלה" onClick={() => move(i, -1)} disabled={i === 0}>▲</button>
                <button className="icobtn" title="למטה" onClick={() => move(i, 1)} disabled={i === picks.length - 1}>▼</button>
                <button className="icobtn" title="להוציא" onClick={() => remove(p.id)}><Ico n="x" /></button>
              </div>
            ))}
            {err && <p className="err" role="alert">{err}</p>}
            <button className="btn primary big" style={{ marginTop: 10, width: "100%" }} disabled={busy || !yoto || picks.length < 2 || !title.trim()} onClick={create}>
              {busy ? <><span className="spin" role="img" aria-label="טוען" />יוצרים את המיקס…</> : <><Ico n="sparkle" />יצירת המיקס ב-Yoto</>}
            </button>
            {picks.length === 1 && <p className="muted small">בוחרים לפחות שתי רצועות.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
