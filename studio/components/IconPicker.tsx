"use client";
import { useEffect, useState } from "react";
import Ico from "./Ico";

export default function IconPicker({ title, current, onPick, onClose }: { title: string; current?: string; onPick: (ref: string) => void; onClose: () => void }) {
  const [text, setText] = useState(title);
  const [list, setList] = useState<{ ref: string; title: string }[] | null>(null);
  const [total, setTotal] = useState(0);
  useEffect(() => {
    setList(null);
    const t = setTimeout(() => fetch(`/api/icons/search?q=${encodeURIComponent(text)}`).then((r) => r.json()).then((d) => { setList(d.icons || []); setTotal(d.total || 0); }).catch(() => setList([])), 300);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div className="modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="panel picker" onClick={(e) => e.stopPropagation()}>
        <div className="row between"><h3 style={{ margin: 0 }}>בחירת אייקון</h3><button className="btn ghost" style={{ padding: "4px 12px" }} onClick={onClose} data-esc aria-label="סגירה"><Ico n="x" /></button></div>
        <p className="muted small">"{title}"{total ? ` · חיפוש בתוך ${total} אייקונים רשמיים של Yoto` : ""}</p>
        <input type="text" autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="חפשו: ארנב, ירח, rocket…" aria-label="חיפוש אייקון" />
        <div className="icongrid">
          {list === null ? <span className="spin" role="img" aria-label="טוען" /> : list.length ? list.map((i) => (
            <button key={i.ref} className={`icobtn big${i.ref === current ? " mine" : ""}`} title={i.title} aria-pressed={i.ref === current} onClick={() => onPick(i.ref)}>
              <img src={`/api/img/icon/${encodeURIComponent(i.ref)}`} alt={i.title} loading="lazy" />
            </button>
          )) : <p className="muted small">לא נמצא. נסו מילה אחרת, למשל "חיה", "לילה", "music".</p>}
        </div>
      </div>
    </div>
  );
}
