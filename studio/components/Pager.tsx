"use client";
import { useState, type ReactNode } from "react";

/** Shows rows 10 at a time with page buttons. kind "table" puts the rows in a table with the given head. */
export default function Pager({ rows, head, kind = "table", size = 10, empty }: { rows: ReactNode[]; head?: ReactNode; kind?: "table" | "list"; size?: number; empty?: ReactNode }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const p = Math.min(page, pages - 1);
  const shown = rows.slice(p * size, p * size + size);
  const go = (i: number) => setPage(Math.max(0, Math.min(pages - 1, i)));
  return (
    <>
      {kind === "table" ? <table className="tbl">{head}<tbody>{shown}</tbody></table> : <ul className="feed">{shown}</ul>}
      {!rows.length && empty}
      {pages > 1 && (
        <div className="pager">
          <button className="btn ghost sm" onClick={() => go(p - 1)} disabled={p === 0} aria-label="הקודם">→</button>
          {Array.from({ length: pages }, (_, i) => i).filter((i) => i === 0 || i === pages - 1 || Math.abs(i - p) <= 1).map((i, k, arr) => (
            <span key={i} style={{ display: "contents" }}>
              {k > 0 && i - arr[k - 1] > 1 && <span className="muted">…</span>}
              <button className={`btn sm ${i === p ? "primary" : "ghost"}`} onClick={() => go(i)} aria-current={i === p}>{i + 1}</button>
            </span>
          ))}
          <button className="btn ghost sm" onClick={() => go(p + 1)} disabled={p === pages - 1} aria-label="הבא">←</button>
          <span className="muted small">{p * size + 1}–{Math.min(rows.length, p * size + size)} מתוך {rows.length}</span>
        </div>
      )}
    </>
  );
}
