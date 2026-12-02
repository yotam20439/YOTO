import { notFound, redirect } from "next/navigation";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { q } from "@/lib/db";
import Top from "@/components/Top";
import { storeStats } from "@/lib/shelf-store";
import StoreRetry from "@/components/StoreRetry";

export const dynamic = "force-dynamic";
export const metadata = { title: "סטטיסטיקות – Yoto Studio", robots: { index: false, follow: false } };

const LABEL: Record<string, string> = {
  pageview: "צפייה בעמוד", signup: "נרשם/ה", login: "התחבר/ה", yoto_connect: "חיבר/ה Yoto",
  job_create: "הדביק/ה קישורים", job_approve: "אישר/ה כרטיס", card_done: "כרטיס נוצר", card_edit: "ערך/ה כרטיס", card_delete: "מחק/ה כרטיס", library_share: "שיתף/ה בספרייה", library_add: "הוסיף/ה מהספרייה", helper_download: "הוריד/ה את תוכנת העזר",
};
const TZ = "Asia/Jerusalem";
const n = (v: any) => Number(v || 0);
const when = (d: any) => new Date(d).toLocaleString("he-IL", { timeZone: TZ, day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function Admin() {
  const u = await currentUser();
  if (!u) redirect("/?next=/admin");
  if (!isAdmin(u.email)) notFound();

  const [kpi] = await q(`select
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '1 day') as v1,
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '7 days') as v7,
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '30 days') as v30,
      count(*) filter (where type='pageview' and ts > now() - interval '30 days') as pv30,
      count(*) filter (where type='signup' and ts > now() - interval '7 days') as s7,
      count(*) filter (where type='card_done') as cards,
      coalesce(sum((meta->>'tracks')::int) filter (where type='card_done'), 0) as tracks
    from events`);
  const [users] = await q("select count(*) as n from users");
  const days = await q(`select to_char(d, 'DD/MM') as day,
      (select count(distinct visitor) from events e where e.type='pageview' and (e.ts at time zone '${TZ}')::date = d) as v,
      (select count(*) from events e where e.type='card_done' and (e.ts at time zone '${TZ}')::date = d) as c
    from generate_series((now() at time zone '${TZ}')::date - 13, (now() at time zone '${TZ}')::date, '1 day') d order by d`);
  const [fun] = await q(`select
      count(distinct visitor) filter (where type='pageview') as visit,
      count(distinct user_id) filter (where type='signup') as signup,
      count(distinct user_id) filter (where type='yoto_connect') as yoto,
      count(distinct user_id) filter (where type='job_create') as job,
      count(distinct user_id) filter (where type='card_done') as card
    from events where ts > now() - interval '30 days'`);
  const pages = await q(`select path, count(*) as n, count(distinct visitor) as v from events
    where type='pageview' and ts > now() - interval '30 days' group by path order by n desc limit 8`);
  const hosts = await q(`select h as host, count(*) as n from events, jsonb_array_elements_text(coalesce(meta->'hosts','[]'::jsonb)) h
    where type='job_create' group by h order by n desc limit 8`);
  const people = await q(`select u.name, u.email, u.created_at,
      (select max(ts) from events e where e.user_id=u.id) as seen,
      (select count(*) from cards c where c.user_id=u.id and c.status='done') as cards,
      exists(select 1 from yoto_tokens t where t.user_id=u.id and t.refresh_token is not null) as yoto
    from users u order by seen desc nulls last limit 50`);
  const recent = await q(`select e.ts, e.type, e.path, e.meta, e.visitor, u.name from events e left join users u on u.id=e.user_id
    order by e.ts desc limit 60`);

  const st = await storeStats();
  const mb = (b: number) => (b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0);
  const maxV = Math.max(1, ...days.map((d) => n(d.v)));
  const funnel = [["ביקרו", fun.visit], ["נרשמו", fun.signup], ["חיברו Yoto", fun.yoto], ["הדביקו קישור", fun.job], ["יצרו כרטיס", fun.card]] as const;
  const top = Math.max(1, n(fun.visit));

  return (
    <>
      <Top name={u.name} />
      <div className="wrap admin">
        <h1>סטטיסטיקות 🔒</h1>
        <p className="muted small">רק את/ה רואה את העמוד הזה. לכל מי שאינו מנהל הכתובת מחזירה "העמוד לא נמצא".</p>

        <div className="kpis">
          <div className="kpi c1"><b>{n(kpi.v1)}</b><span>מבקרים היום</span></div>
          <div className="kpi c2"><b>{n(kpi.v7)}</b><span>מבקרים ב-7 ימים</span></div>
          <div className="kpi c3"><b>{n(kpi.v30)}</b><span>מבקרים ב-30 יום</span><small>{n(kpi.pv30)} צפיות</small></div>
          <div className="kpi c4"><b>{n(users.n)}</b><span>משתמשים רשומים</span><small>+{n(kpi.s7)} השבוע</small></div>
          <div className="kpi c1"><b>{n(kpi.cards)}</b><span>כרטיסים נוצרו</span><small>{n(kpi.tracks)} רצועות</small></div>
          {st.available && (() => {
            const tot = st.total?.bytes ?? st.used;
            const pct = Math.round((tot / st.limit) * 100);
            return (
              <div className={`kpi ${pct >= 90 ? "c4" : pct >= 70 ? "c3" : "c2"}`} title="נפח האחסון ב-Vercel (1GB בחינם)">
                <b>{pct}%</b><span>מקום ב-Vercel</span>
                <small>{mb(tot)}MB מתוך 1GB</small><small>מזה כרטיסי ספרייה: {mb(st.used)}MB</small>
                <i className="meter"><i style={{ width: `${Math.min(100, pct)}%` }} /></i>
              </div>
            );
          })()}
        </div>

        <div className="grid2">
          <div className="panel">
            <h3>מבקרים ב-14 הימים האחרונים</h3>
            <div className="bars">
              {days.map((d) => (
                <div key={d.day} className="bcol" title={`${d.day}: ${n(d.v)} מבקרים, ${n(d.c)} כרטיסים`}>
                  <span className="bn">{n(d.v) || ""}</span>
                  <i style={{ height: `${(n(d.v) / maxV) * 100}%` }} />
                  <span className="bd">{d.day}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="panel">
            <h3>משפך (30 יום)</h3>
            {funnel.map(([label, v]) => (
              <div key={label} className="frow">
                <span>{label}</span>
                <div className="bar"><i style={{ width: `${(n(v) / top) * 100}%` }} /></div>
                <b>{n(v)}</b>
              </div>
            ))}
          </div>
        </div>

        <div className="grid2">
          <div className="panel">
            <h3>עמודים פופולריים (30 יום)</h3>
            <table className="tbl"><thead><tr><th>עמוד</th><th>צפיות</th><th>מבקרים</th></tr></thead>
              <tbody>{pages.map((p) => <tr key={p.path}><td dir="ltr">{p.path}</td><td>{n(p.n)}</td><td>{n(p.v)}</td></tr>)}</tbody></table>
          </div>
          <div className="panel">
            <h3>מאיפה מביאים תוכן</h3>
            {hosts.length ? <table className="tbl"><thead><tr><th>אתר</th><th>פעמים</th></tr></thead>
              <tbody>{hosts.map((h) => <tr key={h.host}><td dir="ltr">{h.host}</td><td>{n(h.n)}</td></tr>)}</tbody></table>
              : <p className="muted small">עוד אין נתונים.</p>}
          </div>
        </div>

        <div className="panel">
          <h3>אחסון כרטיסי הספרייה ב-Vercel</h3>
          {!st.available ? <p className="muted small">האחסון לא מחובר לפרויקט.</p> : <>
            <p className="small muted">מכל ה-1GB, עד {mb(st.budget)}MB לכרטיסי הספרייה; השאר נשאר פנוי לקבצים שחברים מעלים מהטלפון. כשהספרייה מתמלאת, הכרטיסים שהכי פחות מוסיפים מועתקים מה-Yoto שלך במקום מכאן.</p>
            <div className="frow">
              <span>ספרייה: {mb(st.used)}MB מתוך {mb(st.budget)}MB</span>
              <div className="bar"><i style={{ width: `${Math.min(100, (st.used / st.budget) * 100)}%` }} /></div>
              <b>{Math.round((st.used / st.budget) * 100)}%</b>
            </div>
            <p className="small">
              ✅ שמורים: {st.by.saved?.n || 0} · ⏳ בתור: {(st.by.pending?.n || 0) + (st.by.saving?.n || 0)} · 📦 לא נכנסו (מועתקים מה-Yoto שלך): {st.by.full?.n || 0} · ⚠️ נכשלו: {st.by.error?.n || 0}
            </p>
            {st.total && <div className="frow">
              <span>כל האחסון: {mb(st.total.bytes)}MB מתוך 1GB</span>
              <div className="bar"><i style={{ width: `${Math.min(100, (st.total.bytes / st.limit) * 100)}%` }} /></div>
              <b>{st.total.files} קבצים</b>
            </div>}
            {st.errors.map((e: any, i: number) => <p key={i} className="muted small">⚠️ {e.title}: {e.store_error}</p>)}
            <StoreRetry />
          </>}
        </div>

        <div className="panel">
          <h3>משתמשים</h3>
          <table className="tbl"><thead><tr><th>שם</th><th>מייל</th><th>הצטרף/ה</th><th>נראה/תה לאחרונה</th><th>Yoto</th><th>כרטיסים</th></tr></thead>
            <tbody>{people.map((p) => (
              <tr key={p.email}><td>{p.name}</td><td dir="ltr">{p.email}</td><td>{when(p.created_at)}</td><td>{p.seen ? when(p.seen) : "—"}</td><td>{p.yoto ? "✅" : "—"}</td><td>{n(p.cards)}</td></tr>
            ))}</tbody></table>
        </div>

        <div className="panel">
          <h3>פעילות אחרונה</h3>
          <ul className="feed">
            {recent.map((e, i) => (
              <li key={i}>
                <span className="t">{when(e.ts)}</span>
                <span className={`pill ${e.type === "card_done" ? "ok" : e.type === "pageview" ? "" : "run"}`}>{LABEL[e.type] || e.type}</span>
                <span>{e.name || `אורח/ת ${String(e.visitor || "").slice(0, 4)}`}</span>
                <span className="muted small" dir="auto">
                  {e.type === "pageview" ? e.path : e.meta?.title || (e.meta?.hosts || []).join(", ") || (e.meta?.cards ? `${e.meta.cards} כרטיסים, ${e.meta.tracks} רצועות` : "")}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  );
}
