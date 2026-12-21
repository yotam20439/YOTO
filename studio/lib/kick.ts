import { after } from "next/server";
import { internalSecret } from "./auth";
import { siteUrl } from "@/lib/site";

/** Fire-and-forget the next processing slice so work continues even if no browser is open. */
export function kick(origin: string, jobId: string) {
  const base = siteUrl(origin);
  after(async () => {
    try {
      await fetch(`${base}/api/jobs/${jobId}/tick`, { method: "POST", headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(8000) });
    } catch {}
  });
}

/**
 * Work that stopped: a job with server-side work left (links to read, uploads, Yoto still converting)
 * that nothing has touched for 3 minutes, because the chain of background slices broke. Any visit to the
 * site wakes up one such job, at most once a minute for the whole site.
 */
export async function kickStale(origin: string) {
  const { one } = await import("./db");
  const now = Date.now();
  const gate = await one(`insert into kv(k,v) values('stale_kick',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 60_000]);
  if (!gate) return;
  const j = await one(`select j.id from jobs j where j.status in ('resolving','processing') and coalesce(j.ticked_at,0) < $1 and j.last_tick < $2
      and j.created_at > now() - interval '3 days'
      and ((j.status='resolving' and exists (select 1 from sources s where s.job_id=j.id and s.status='pending'))
        or (j.status='processing' and exists (select 1 from items i where i.job_id=j.id and i.included and (i.status in ('uploading','transcoding') or (i.kind='online' and i.status='pending'))))
        or (j.status='processing' and exists (select 1 from cards c where c.job_id=j.id and c.status in ('planned','building'))
            and not exists (select 1 from items i where i.job_id=j.id and i.included and i.status not in ('ready','error'))))
      order by coalesce(j.ticked_at,0) limit 1`, [now - 180_000, now - 55_000]);
  if (j) kick(origin, j.id);
}

/** Someone who stopped at choosing tracks gets one reminder, half an hour later (if they turned notifications on). */
export async function remindReview() {
  const { one, q } = await import("./db");
  const now = Date.now();
  const gate = await one(`insert into kv(k,v) values('review_remind',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [now, now - 60_000]);
  if (!gate) return;
  const jobs = await q(`update jobs set reminded=true where id in (select id from jobs where status='review' and not coalesce(reminded,false)
      and updated_at < now() - make_interval(mins => $1) and created_at > now() - interval '3 days' order by created_at limit 5) returning id, user_id, title`, [Number(process.env.REVIEW_REMIND_MIN ?? 30)]);
  if (!jobs.length) return;
  const { notify } = await import("./push");
  for (const j of jobs) {
    await notify(j.user_id, { title: "הכרטיס שלך מחכה 🎧", body: `${j.title ? `"${j.title}": ` : ""}נשאר רק לבחור רצועות ולאשר, והוא עולה ל-Yoto.`, url: `/jobs/${j.id}`, tag: `review-${j.id}` });
  }
}

/**
 * One round of the site's background work: wake a stalled job, remind about tracks waiting to be chosen,
 * the watch (alerts, summaries, posts) and the weekly new-cards round. Each part keeps its own gate in kv,
 * so calling this often is cheap. Runs from the cron /api/cron/tick on the live site.
 */
export async function backgroundRound(origin = "") {
  await kickStale(origin).catch(() => {});
  await remindReview().catch(() => {});
  await (await import("./watch")).watch().catch((e) => console.error("watch", e));
  await (await import("./digest")).weeklyDigest().catch((e) => console.error("digest", e));
  // files from before the move: copy what's still in Vercel Blob to R2, until none is left
  await (await import("./files")).copyRound().catch((e) => console.error("copy files", e));
  // once a day: unused uploads and drafts left for 14 days go to a 7-day trash (lib/cleanup.ts)
  await (await import("./cleanup")).cleanupRound().catch((e) => console.error("cleanup", e));
}
