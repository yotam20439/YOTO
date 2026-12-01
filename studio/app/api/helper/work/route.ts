import { helperUser } from "@/lib/helper";
import { json, fail } from "@/lib/http";
import { q, one } from "@/lib/db";

export async function GET(req: Request) {
  const u = await helperUser(req);
  if (!u) return fail("bad key", 401);
  const now = Date.now();
  // release work that a helper started but never finished
  await q(`update sources set status='needs_helper' where status='listing' and job_id in (select id from jobs where user_id=$1) and created_at < now() - interval '10 minutes' and error='listing'`, [u.id]);
  await q(`update items set status='waiting_helper' where status in ('downloading','uploading_local') and updated_at < $2 and job_id in (select id from jobs where user_id=$1)`, [u.id, now - 20 * 60_000]);

  const src = await one(
    `update sources set status='listing', error='listing' where id = (
       select s.id from sources s join jobs j on j.id=s.job_id where j.user_id=$1 and s.status='needs_helper' order by s.created_at limit 1)
     returning id, url`, [u.id]);
  if (src) {
    const limit = /list=RD/.test(src.url) ? 50 : /list=|\/(@|channel\/|c\/|user\/)/.test(src.url) ? 300 : 1;
    return json({ task: { type: "list", sourceId: src.id, url: src.url, limit } });
  }
  const it = await one(
    `update items set status='downloading', updated_at=$2 where id = (
       select i.id from items i join jobs j on j.id=i.job_id where j.user_id=$1 and j.status='processing' and i.status='waiting_helper' and i.included order by j.created_at, i.pos limit 1)
     returning id, url, title`, [u.id, now]);
  if (it) return json({ task: { type: "download", itemId: it.id, url: it.url, title: it.title } });
  const waiting = await one(`select count(*)::int as n from jobs where user_id=$1 and status in ('resolving','review','processing')`, [u.id]);
  return json({ task: null, activeJobs: Number(waiting?.n || 0) });
}
