import { q } from "./db";
import { randomBytes } from "node:crypto";

/**
 * Visits grouped into sessions, for the admin page: how long people stay and how many pages they see. A page view
 * continues the browser's session if it came within 30 minutes of the last sign of life, otherwise it starts a new one.
 * The other signs of life: a "left" signal when the tab is hidden or closed, and a ping when it comes back or every
 * 3 hours while it stays in front; these only extend a session (by up to 3 hours, so reading one page for a long
 * time still counts). Duration = first to last sign of life.
 */
export async function touchSession(visitor: string, userId: string | null, mobile: boolean, page: boolean) {
  await q(`with s as (select id from sessions where visitor=$1 and last_seen > now() - ($7::int * interval '1 minute') order by last_seen desc limit 1),
           u as (update sessions set last_seen=now(), pages=pages+$3, user_id=coalesce(user_id,$2) where id in (select id from s) returning id)
           insert into sessions(id, visitor, user_id, mobile, pages) select $4,$1,$2,$5,1 where not exists (select 1 from u) and $6`,
    [visitor, userId, page ? 1 : 0, "s_" + randomBytes(9).toString("base64url"), mobile, page, page ? 30 : 185]).catch(() => {});
}

export type SessionStats = { sessions: number; visitors: number; avgMin: number; medianMin: number; avgPages: number; bounce: number; phone: { n: number; avgMin: number }; computer: { n: number; avgMin: number }; since: string | null; byDay: [string, number, number][] };

/** Over the last `days` days. Sessions still going (seen in the last 30 minutes) count as they are so far. */
export async function sessionStats(days = 7): Promise<SessionStats> {
  const r = (await q(`select count(*)::int as n, count(distinct visitor)::int as v,
      coalesce(avg(extract(epoch from last_seen-started)),0)::float as avg_s,
      coalesce(percentile_cont(0.5) within group (order by extract(epoch from last_seen-started)),0)::float as med_s,
      coalesce(avg(pages),0)::float as pages,
      coalesce(avg(case when pages<=1 and last_seen-started < interval '1 minute' then 1 else 0 end),0)::float as bounce,
      count(*) filter (where mobile)::int as pn, coalesce(avg(extract(epoch from last_seen-started)) filter (where mobile),0)::float as pavg,
      count(*) filter (where not mobile)::int as cn, coalesce(avg(extract(epoch from last_seen-started)) filter (where not mobile),0)::float as cavg,
      (select min(started)::date::text from sessions) as since
    from sessions where started > now() - ($1::int || ' days')::interval`, [days]).catch(() => []))[0] || {};
  const byDay = (await q(`select (started at time zone 'Asia/Jerusalem')::date::text as d, count(*)::int as n, coalesce(avg(extract(epoch from last_seen-started)),0)::float as s
    from sessions where started > now() - ($1::int || ' days')::interval group by 1 order by 1`, [days]).catch(() => [])).map((x: any) => [x.d, x.n, x.s / 60] as [string, number, number]);
  return { sessions: r.n || 0, visitors: r.v || 0, avgMin: (r.avg_s || 0) / 60, medianMin: (r.med_s || 0) / 60, avgPages: r.pages || 0, bounce: r.bounce || 0,
    phone: { n: r.pn || 0, avgMin: (r.pavg || 0) / 60 }, computer: { n: r.cn || 0, avgMin: (r.cavg || 0) / 60 }, since: r.since || null, byDay };
}

/**
 * Once: sessions for the past, rebuilt from the page-view events (since the 1st of the previous month). Same 30-minute
 * rule; there were no pings in the history, so these run from the first page to the last one (shorter than live ones).
 * Only before the first live session, so nothing is counted twice. Admins' signed-in visits are left out.
 */
export async function backfillSessions() {
  const { isAdmin } = await import("./track");
  const admins = (await q("select id, email from users")).filter((u: any) => isAdmin(u.email)).map((u: any) => u.id);
  const r = await q(`with first_live as (select coalesce(min(started), now()) as t from sessions where id like 's\\_%'),
    ev as (select coalesce(visitor, 'u:' || user_id) as v, user_id, ts, coalesce((meta->>'mobile')::boolean, false) as mobile
      from events where type='pageview' and (visitor is not null or user_id is not null) and ts < (select t from first_live)
        and ts > date_trunc('month', now()) - interval '1 month' and not (coalesce(user_id,'') = any($1::text[]))),
    g as (select *, case when lag(ts) over (partition by v order by ts) > ts - interval '30 minutes' then 0 else 1 end as brk from ev),
    s as (select *, sum(brk) over (partition by v order by ts) as n from g)
    insert into sessions(id, visitor, user_id, mobile, pages, started, last_seen)
      select 'h_' || md5(v || n::text), v, max(user_id), bool_or(mobile), count(*), min(ts), max(ts) from s group by v, n
    on conflict (id) do nothing returning id`, [admins]);
  return r.length;
}
