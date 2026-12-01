import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { createJob } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { q } from "@/lib/db";
import { track } from "@/lib/track";

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { links, title } = await req.json();
  const urls = String(links || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  if (!urls.length) return fail("לא מצאתי קישורים. הדביקו כתובת שמתחילה ב-https://");
  if (urls.length > 40) return fail("עד 40 קישורים בכל פעם");
  const id = await createJob(u.id, [...new Set(urls)], String(title || ""));
  await track("job_create", { userId: u.id, meta: { job: id, links: urls.length, hosts: [...new Set(urls.map((x) => { try { return new URL(x).hostname.replace(/^www\./, ""); } catch { return ""; } }))] } });
  kick(originOf(req), id);
  return json({ id });
}

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const jobs = await q(
    `select j.id, j.title, j.status, j.created_at,
       (select count(*)::int from items i where i.job_id=j.id and i.included) as total,
       (select count(*)::int from items i where i.job_id=j.id and i.included and i.status in ('ready','error')) as done
     from jobs j where j.user_id=$1 order by j.created_at desc limit 30`,
    [u.id],
  );
  return json({ jobs });
}
