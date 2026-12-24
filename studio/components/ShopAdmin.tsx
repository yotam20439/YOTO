"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";
import { ask, tell } from "./Dialog";

type Item = { id: string; name: string; blurb: string; price: string; url: string; img: string; cat: string; store: string; on: boolean };
const CATS = [["players", "נגנים"], ["cards", "כרטיסים"], ["gear", "אביזרים"], ["more", "עוד דברים שאנחנו אוהבים"]];
const blank = (): Item => ({ id: Math.random().toString(36).slice(2, 10), name: "", blurb: "", price: "", url: "", img: "", cat: "players", store: "", on: true });

/** The editor behind /admin/shop: products with their affiliate links, order, and the switch that opens /shop to everyone. */
export default function ShopAdmin() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [open, setOpen] = useState(false);
  const [clicks, setClicks] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<Item | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    fetch("/api/admin/shop").then((r) => r.json()).then((d) => { setItems(d.items || []); setOpen(!!d.open); setClicks(d.clicks || {}); }).catch(() => setErr("לא הצלחתי לטעון"));
  }, []);

  async function save(next: Item[], nextOpen = open) {
    setBusy(true); setErr("");
    const r = await fetch("/api/admin/shop", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ open: nextOpen, items: next }) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(d.error || "השמירה נכשלה"); return false; }
    setItems(d.items); setOpen(!!d.open);
    return true;
  }
  const move = (i: number, by: number) => { if (!items) return; const n = [...items]; const j = i + by; if (j < 0 || j >= n.length) return; [n[i], n[j]] = [n[j], n[i]]; save(n); };
  async function remove(it: Item) { if (items && await ask(`למחוק את "${it.name}"?`, { ok: "מחיקה", danger: true })) save(items.filter((x) => x.id !== it.id)); }
  async function toggleOpen() {
    if (!items) return;
    if (!open && !await ask("לפתוח את עמוד ההמלצות לכולם? הוא יופיע בכתובת myostudio.net/shop (בלי קישור מהתפריט, עד שנוסיף).", { ok: "פתיחה לכולם" })) return;
    if (await save(items, !open)) tell(!open ? "העמוד פתוח לכולם" : "העמוד מוסתר שוב");
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!edit || !items) return;
    const exists = items.some((x) => x.id === edit.id);
    if (await save(exists ? items.map((x) => (x.id === edit.id ? edit : x)) : [...items, edit])) setEdit(null);
  }
  const f = (k: keyof Item) => ({ value: String(edit?.[k] ?? ""), onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setEdit((x) => x && { ...x, [k]: e.target.value }) });

  if (!items) return <div className="panel"><p className="muted">{err || "טוען…"}</p></div>;
  return (
    <>
      <div className="panel">
        <div className="row between" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <div>
            <b>{open ? <><Ico n="check" />העמוד פתוח לכולם</> : <><Ico n="lock" />העמוד מוסתר</>}</b>
            <div className="small muted">{open ? "כל מי שנכנס ל-/shop רואה אותו." : "רק אדמינים רואים את /shop. לאחרים הוא לא קיים, ומנועי חיפוש לא סורקים אותו."}</div>
          </div>
          <div className="row" style={{ gap: 8 }}>
            <a className="btn ghost small" href="/shop" target="_blank"><Ico n="search" />לראות את העמוד</a>
            <button className="btn small" onClick={toggleOpen} disabled={busy}>{open ? "להסתיר שוב" : "לפתוח לכולם"}</button>
          </div>
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="panel">
        <div className="row between" style={{ alignItems: "center", marginBottom: 8 }}>
          <h2 className="h3" style={{ margin: 0 }}>מוצרים ({items.length})</h2>
          <button className="btn primary small" onClick={() => setEdit(blank())}><Ico n="plus" />מוצר חדש</button>
        </div>
        {!items.length && <p className="muted small">עוד אין מוצרים. מוסיפים כל מוצר עם קישור השותפים שלו מהתוכנית (Amazon, Yoto, חנות ישראלית…).</p>}
        <ul className="shoplist">
          {items.map((it, i) => (
            <li key={it.id}>
              {it.img ? <img src={it.img} alt={it.name} referrerPolicy="no-referrer" /> : <span className="shopnoimg sm" aria-hidden="true"><Ico n="headphones" /></span>}
              <div className="grow">
                <b>{it.name}</b> <span className="small muted">· {CATS.find((c) => c[0] === it.cat)?.[1]}{it.price ? ` · ${it.price}` : ""}{it.store ? ` · ${it.store}` : ""}</span>
                <div className="small muted">{!it.on ? "מוסתר · " : ""}{it.url ? `${clicks[it.id] || 0} לחיצות` : "חסר קישור"}</div>
              </div>
              <div className="row" style={{ gap: 4 }}>
                <button className="chipbtn" onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label={`להזיז את ${it.name} למעלה`}>▲</button>
                <button className="chipbtn" onClick={() => move(i, 1)} disabled={busy || i === items.length - 1} aria-label={`להזיז את ${it.name} למטה`}>▼</button>
                <button className="chipbtn" onClick={() => setEdit({ ...it })} aria-label={`עריכת ${it.name}`}><Ico n="pencil" /></button>
                <button className="chipbtn" onClick={() => remove(it)} aria-label={`מחיקת ${it.name}`}><Ico n="trash" /></button>
              </div>
            </li>
          ))}
        </ul>
      </div>
      {edit && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="shopedit" onClick={(e) => e.target === e.currentTarget && setEdit(null)}>
          <form className="modalbox shopform" onSubmit={submit}>
            <button type="button" className="x" onClick={() => setEdit(null)} aria-label="סגירה">×</button>
            <h2 id="shopedit" className="h3" style={{ marginTop: 0 }}>{items.some((x) => x.id === edit.id) ? "עריכת מוצר" : "מוצר חדש"}</h2>
            <label htmlFor="sh-name">שם המוצר</label><input id="sh-name" required maxLength={80} {...f("name")} placeholder="למשל: נגן Yoto Player" />
            <label htmlFor="sh-cat">קטגוריה</label>
            <select id="sh-cat" {...f("cat")}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <label htmlFor="sh-url">קישור שותפים</label><input id="sh-url" dir="ltr" type="url" maxLength={800} {...f("url")} placeholder="https://…" />
            <label htmlFor="sh-store">שם החנות</label><input id="sh-store" maxLength={40} {...f("store")} placeholder="למשל: אמזון" />
            <label htmlFor="sh-price">מחיר (טקסט חופשי)</label><input id="sh-price" maxLength={30} {...f("price")} placeholder="למשל: כ-₪450" />
            <label htmlFor="sh-img">כתובת תמונה</label><input id="sh-img" dir="ltr" type="url" maxLength={800} {...f("img")} placeholder="https://… (תמונה מתוכנית השותפים)" />
            <label htmlFor="sh-blurb">למה אנחנו ממליצים</label><textarea id="sh-blurb" rows={3} maxLength={300} {...f("blurb")} />
            <label className="row" style={{ gap: 8, alignItems: "center" }}><input type="checkbox" role="switch" className="switch" checked={edit.on} onChange={(e) => setEdit({ ...edit, on: e.target.checked })} />מוצג בעמוד</label>
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn primary" disabled={busy}>{busy ? "שומר…" : "שמירה"}</button>
              <button type="button" className="btn ghost" onClick={() => setEdit(null)}>ביטול</button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
