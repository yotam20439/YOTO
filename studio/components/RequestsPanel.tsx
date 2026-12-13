import { q } from "@/lib/db";
import Ico from "./Ico";

/** Admin overview: requests for the library still waiting for a card, newest first. */
export default async function RequestsPanel() {
  const rows = await q(`select r.id, r.text, r.votes, r.created_at, u.name, u.id as uid from library_requests r left join users u on u.id=r.user_id
    where r.done_entry is null order by r.created_at desc limit 12`).catch(() => []);
  if (!rows.length) return null;
  const ago = (d: any) => { const h = Math.round((Date.now() - new Date(d).getTime()) / 36e5); return h < 1 ? "עכשיו" : h < 24 ? `לפני ${h} ש׳` : `לפני ${Math.round(h / 24)} ימים`; };
  return (
    <div className="panel" id="requests-admin">
      <h3 style={{ marginTop: 0 }}><Ico n="chat" />בקשות לספרייה שמחכות ({rows.length})</h3>
      <ul className="reqlist">
        {rows.map((r: any) => (
          <li key={r.id}>
            <span className="reqtext"><b>{r.text}</b><small className="reqmeta">{r.uid ? <a href={`/admin/users/${r.uid}`}>{r.name || "משתמש"}</a> : "משתמש שנמחק"} · {ago(r.created_at)}{Number(r.votes) > 1 ? ` · ${r.votes} רוצים` : ""}</small></span>
          </li>
        ))}
      </ul>
      <a className="btn small" href="/library#requests"><Ico n="books" />למילוי בקשה מהספרייה</a>
    </div>
  );
}
