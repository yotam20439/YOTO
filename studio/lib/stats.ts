import { q } from "./db";

/**
 * Everything the stats page shows. By default the admin is left out: their account, and every browser
 * that ever signed in to it, so testing the site doesn't inflate the numbers.
 */
const TZ = "Asia/Jerusalem";
const n = (v: any) => Number(v || 0);

export async function adminScope(includeAdmin: boolean) {
  const emails = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  if (includeAdmin || !emails.length) return { ids: [] as string[], vis: [] as string[] };
  const ids = (await q("select id from users where lower(email) = any($1)", [emails])).map((r) => r.id);
  const vis = ids.length ? (await q("select distinct visitor from events where user_id = any($1) and visitor is not null", [ids])).map((r) => r.visitor) : [];
  return { ids, vis };
}

/** A CTE named ev with the events that count. Params $1 = admin ids, $2 = admin browsers. */
const EV = `ev as (select * from events where coalesce(user_id,'') <> all($1::text[]) and coalesce(visitor,'') <> all($2::text[]))`;
const US = `us as (select * from users where id <> all($1::text[]))`;

/* ---------- where visits come from ---------- */
const SOURCES: [RegExp, string][] = [
  [/linkedin|lnkd\.in/, "לינקדאין"], [/whatsapp|wa\.me/, "וואטסאפ"], [/facebook|fb\.|fb$/, "פייסבוק"], [/instagram/, "אינסטגרם"],
  [/google\./, "גוגל"], [/(^|\.)t\.co$|twitter|(^|\.)x\.com/, "X / טוויטר"], [/t\.me|telegram/, "טלגרם"], [/yoto/, "Yoto"], [/claude\.ai/, "Claude"],
];
const FROM: Record<string, string> = { linkedin: "לינקדאין", li: "לינקדאין", whatsapp: "וואטסאפ", wa: "וואטסאפ", facebook: "פייסבוק", fb: "פייסבוק", instagram: "אינסטגרם", ig: "אינסטגרם", email: "מייל", mail: "מייל" };
export function sourceName(from?: string | null, ref?: string | null) {
  if (from) return FROM[from] || from;
  if (!ref) return "";
  let host = "";
  try { host = new URL(ref).hostname.replace(/^www\.|^m\.|^l\./, ""); } catch { return ""; }
  for (const [re, name] of SOURCES) if (re.test(host)) return name;
  return host;
}

export async function stats(includeAdmin: boolean) {
  const { ids, vis } = await adminScope(includeAdmin);
  const P = [ids, vis];
  const W = (sql: string) => q(`with ${EV}, ${US} ${sql}`, P);

  const [kpi] = await W(`select
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '1 day') as v1,
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '7 days') as v7,
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '30 days') as v30,
      count(*) filter (where type='pageview' and ts > now() - interval '30 days') as pv30,
      count(*) filter (where type='card_done') as cards,
      coalesce(sum((meta->>'tracks')::int) filter (where type='card_done'), 0) as tracks,
      count(distinct visitor) filter (where type='pageview' and ts > now() - interval '30 days' and meta->>'mobile' = 'true') as mob30
    from ev`);
  const [users] = await W(`select count(*) as n, count(*) filter (where created_at > now() - interval '7 days') as s7 from us`);
  // coming back: browsers seen on more than one day (Israel time) in 30 days, and today's visitors who had been here on an earlier day
  const [back] = await W(`, d as (select visitor, (ts at time zone '${TZ}')::date as day from ev where type='pageview' and ts > now() - interval '30 days' and visitor is not null group by 1, 2)
    select (select count(*) from (select visitor from d group by visitor having count(*) >= 2) x) as v30,
           (select count(*) from d t where t.day = (now() at time zone '${TZ}')::date and exists (select 1 from d e where e.visitor = t.visitor and e.day < t.day)) as today`);

  const days = await W(`select to_char(d, 'DD/MM') as day,
      (select count(distinct visitor) from ev e where e.type='pageview' and (e.ts at time zone '${TZ}')::date = d) as v,
      (select count(*) from ev e where e.type='card_done' and (e.ts at time zone '${TZ}')::date = d) as c
    from generate_series((now() at time zone '${TZ}')::date - 13, (now() at time zone '${TZ}')::date, '1 day') d order by d`);

  // funnel: the people who signed up in the last 30 days, and how far each of them got (ever)
  const [fun] = await W(`select
      (select count(distinct visitor) from ev where type='pageview' and ts > now() - interval '30 days') as visit,
      count(*) as signup,
      count(*) filter (where exists(select 1 from ev e where e.user_id=us.id and e.type='yoto_connect')) as yoto,
      count(*) filter (where exists(select 1 from ev e where e.user_id=us.id and e.type in ('job_create','library_add'))) as job,
      count(*) filter (where exists(select 1 from ev e where e.user_id=us.id and e.type='card_done')) as card
    from us where created_at > now() - interval '30 days'`);

  const pages = await W(`select path, count(*) as n, count(distinct visitor) as v from ev
    where type='pageview' and ts > now() - interval '30 days' group by path order by n desc limit 8`);
  const hosts = await W(`select h as host, count(*) as n from ev, jsonb_array_elements_text(coalesce(meta->'hosts','[]'::jsonb)) h
    where type='job_create' and ts > now() - interval '30 days' group by h order by n desc limit 8`);

  // ---- where visitors came from: each browser's first visit with a known source in 30 days
  const firsts = await W(`select distinct on (visitor) visitor, meta->>'from' as f, meta->>'ref' as r from ev
    where type='pageview' and ts > now() - interval '30 days' and (meta ? 'from' or meta ? 'ref')
    order by visitor, ts`);
  const allVis = await W(`select distinct visitor from ev where type='pageview' and ts > now() - interval '30 days' and visitor is not null`);
  const signedVis = new Set((await W(`select distinct visitor from ev where type='signup' and ts > now() - interval '30 days'`)).map((r) => r.visitor));
  const cardVis = new Set((await W(`select distinct e.visitor from ev e where e.type='pageview' and e.user_id in (select user_id from ev where type='card_done')`)).map((r) => r.visitor));
  const srcOf = new Map(firsts.map((r) => [r.visitor, sourceName(r.f, r.r)]));
  const bySrc = new Map<string, { v: number; s: number; c: number }>();
  for (const { visitor } of allVis) {
    const k = srcOf.get(visitor) || "ישיר / וואטסאפ / לא ידוע";
    const o = bySrc.get(k) || { v: 0, s: 0, c: 0 };
    o.v++; if (signedVis.has(visitor)) o.s++; if (cardVis.has(visitor)) o.c++;
    bySrc.set(k, o);
  }
  const sources = [...bySrc.entries()].map(([name, o]) => ({ name, ...o })).sort((a, b) => b.v - a.v).slice(0, 10);

  // ---- what went wrong (30 days, people other than the admin)
  const [jobs] = await q(`select count(*) as total,
      count(*) filter (where j.status='done') as done,
      count(*) filter (where j.status='empty') as empty,
      count(*) filter (where j.status='review') as review,
      count(*) filter (where j.status='needs_yoto') as needs_yoto,
      count(*) filter (where j.status in ('resolving','processing') and j.updated_at >= now() - interval '2 hours') as running,
      count(*) filter (where j.status='done' and exists (select 1 from items i where i.job_id=j.id and i.included and i.status='error')) as done_partial,
      count(*) filter (where j.status='done' and exists (select 1 from cards c where c.job_id=j.id and c.status='error')) as done_card_err,
      count(*) filter (where j.status not in ('done','empty','review') and j.updated_at < now() - interval '2 hours' and not (exists (select 1 from sources s where s.job_id=j.id and s.status in ('needs_helper','listing')) or exists (select 1 from items i where i.job_id=j.id and i.included and i.status in ('waiting_helper','downloading','uploading_local')))) as stuck,
      count(*) filter (where j.status not in ('done','empty','review') and (exists (select 1 from sources s where s.job_id=j.id and s.status in ('needs_helper','listing')) or exists (select 1 from items i where i.job_id=j.id and i.included and i.status in ('waiting_helper','downloading','uploading_local')))) as helper_wait,
      (select count(*) from cards c where c.status='error' and c.created_at > now() - interval '30 days' and c.user_id <> all($1::text[])) as card_err,
      (select count(*) from items i join jobs jj on jj.id=i.job_id where i.status='error' and jj.created_at > now() - interval '30 days' and jj.user_id <> all($1::text[])) as item_err
    from jobs j where j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[])`, [ids]);
  const errors = await q(`select regexp_replace(e, '[0-9]{3,}', '…', 'g') as msg, count(*) as n, (array_agg(distinct host))[1:3] as hosts from (
      select i.error as e, case when i.url like 'libblob:%' or i.url like 'yotocopy:%' then 'ספרייה' when i.url like 'blob:%' then 'קובץ מהטלפון'
        else substring(i.url from '^https?://(?:www\\.)?([^/:]+)') end as host
      from items i join jobs j on j.id=i.job_id where i.status='error' and j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[])
      union all
      select s.error, substring(s.url from '^https?://(?:www\\.)?([^/:]+)') from sources s join jobs j on j.id=s.job_id
      where s.status='error' and j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[])
    ) x where coalesce(e,'') <> '' group by 1 order by n desc limit 8`, [ids]);
  // the links themselves, so each failure can be looked at and fixed
  const failedLinks = await q(`select s.url, s.error, to_char(j.created_at at time zone '${TZ}', 'DD/MM HH24:MI') as at, us.name from sources s join jobs j on j.id=s.job_id left join users us on us.id=j.user_id
      where s.status='error' and j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[]) order by j.created_at desc limit 40`, [ids]);
  const stuckJobs = await q(`select j.id, j.status, to_char(j.created_at at time zone '${TZ}', 'DD/MM HH24:MI') as at, us.name,
      (select string_agg(s.url, ' ') from sources s where s.job_id=j.id) as urls,
      (select count(*) from items i where i.job_id=j.id and i.included) as n,
      (select string_agg(distinct i.status, ', ') from items i where i.job_id=j.id and i.included) as item_states,
      (select max(i.error) from items i where i.job_id=j.id and i.status='error') as err
    from jobs j left join users us on us.id=j.user_id where j.status not in ('done','empty','review') and j.updated_at < now() - interval '2 hours' and not (exists (select 1 from sources s where s.job_id=j.id and s.status in ('needs_helper','listing')) or exists (select 1 from items i where i.job_id=j.id and i.included and i.status in ('waiting_helper','downloading','uploading_local')))
      and j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[]) order by j.created_at desc limit 20`, [ids]);
  const hostOk = await q(`select host, count(*) filter (where status='ready') as ok, count(*) filter (where status='error') as bad from (
      select i.status, case when i.url like 'libblob:%' or i.url like 'yotocopy:%' then 'ספרייה' when i.url like 'blob:%' then 'קובץ מהטלפון'
        else substring(i.url from '^https?://(?:www\\.)?([^/:]+)') end as host
      from items i join jobs j on j.id=i.job_id where i.included and i.status in ('ready','error') and j.created_at > now() - interval '30 days' and j.user_id <> all($1::text[])
    ) x group by host order by count(*) desc limit 8`, [ids]);

  // ---- where each person is stuck
  const people = await W(`select us.id, us.blocked, us.name, us.email, us.country, us.created_at,
      (select max(ts) from ev e where e.user_id=us.id) as seen,
      exists(select 1 from yoto_tokens t where t.user_id=us.id and t.refresh_token is not null) as yoto,
      (select count(*) from cards c where c.user_id=us.id and c.status='done') as cards,
      (select count(*) from jobs j where j.user_id=us.id) as jobs,
      (select j.status from jobs j where j.user_id=us.id order by j.created_at desc limit 1) as last_status,
      (select j.updated_at < now() - interval '2 hours' from jobs j where j.user_id=us.id order by j.created_at desc limit 1) as last_old,
      (select coalesce(nullif(i.error,''), nullif(s.error,'')) from jobs j left join items i on i.job_id=j.id and i.status='error' left join sources s on s.job_id=j.id and s.status='error'
         where j.user_id=us.id order by j.created_at desc limit 1) as last_error
    from us order by seen desc nulls last limit 300`);
  const stage = (p: any): { label: string; tone: string } => {
    if (n(p.cards) > 0) return { label: `✅ יצר/ה ${n(p.cards)} כרטיסים`, tone: "ok" };
    if (!p.yoto) return { label: "🙋 נרשם/ה, לא חיבר/ה Yoto", tone: "wait" };
    if (!n(p.jobs)) return { label: "🔗 חיבר/ה Yoto, עוד לא הדביק/ה קישור", tone: "wait" };
    if (p.last_status === "empty" || p.last_status === "error" || p.last_error) return { label: `❌ ניסה/תה ונכשל${p.last_error ? `: ${String(p.last_error).slice(0, 60)}` : ""}`, tone: "bad" };
    if (p.last_status === "review") return { label: "⏸️ באמצע בחירת רצועות", tone: "wait" };
    if (p.last_old) return { label: "🧊 יצירה נתקעה", tone: "bad" };
    return { label: "⏳ כרטיס בתהליך", tone: "run" };
  };

  // ---- the library: added from it vs built from links, and the favourites
  const [lib] = await q(`select
      count(*) filter (where exists(select 1 from sources s where s.job_id=c.job_id and s.url like 'library:%')) as from_lib,
      count(*) filter (where not exists(select 1 from sources s where s.job_id=c.job_id and s.url like 'library:%')) as own
    from cards c where c.status='done' and c.user_id <> all($1::text[])`, [ids]);
  const favs = await q(`select l.title, count(e.*) as n from library l join events e on e.type='library_add' and e.meta->>'entry' = l.id
      and coalesce(e.user_id,'') <> all($1::text[]) group by l.id, l.title order by n desc limit 6`, [ids]);
  const loved = await q(`select title, likes from library where not hidden and likes > 0 order by likes desc limit 6`);
  const [libAdds] = await W(`select count(*) filter (where ts > now() - interval '30 days') as m, count(*) as all from ev where type='library_add'`);

  // ---- coming back
  const [ret] = await W(`select count(*) filter (where w >= 1) as made, count(*) filter (where w >= 2) as again,
      count(*) filter (where d >= 2) as back_days from (
        select us.id,
          (select count(distinct date_trunc('week', ts at time zone '${TZ}')) from ev e where e.user_id=us.id and e.type='card_done') as w,
          (select count(distinct (ts at time zone '${TZ}')::date) from ev e where e.user_id=us.id) as d
        from us) x`);

  const recent = (views: boolean) => W(`select e.ts, e.type, e.path, e.meta, e.visitor, u.name from ev e left join users u on u.id=e.user_id
    ${views ? "" : "where e.type not in ('pageview','login_fail','login_fail_ip')"} order by e.ts desc limit 200`);

  return {
    kpi, users, back, days, fun, pages, hosts, sources, jobs, errors, failedLinks, stuckJobs, hostOk, lib, favs, loved, libAdds, ret,
    people: people.map((p: any) => ({ ...p, stage: stage(p) }) as any), recent, excluded: ids.length > 0,
  };
}
