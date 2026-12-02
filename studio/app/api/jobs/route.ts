import { overLimit } from "@/lib/limits";
import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { createJob, addUploads } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { q } from "@/lib/db";
import { track } from "@/lib/track";

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const limit = await overLimit(u, "job_create");
  if (limit) return fail(limit, 429);
  const { links, title, files } = await req.json();
  const ups = (Array.isArray(files) ? files : []).filter((f: any) => typeof f?.pathname === "string" && f.pathname.startsWith(`u/${u.id}/`)).slice(0, 100);
  const urls = String(links || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  if (!urls.length && !ups.length) return fail("לא מצאתי קישורים. הדביקו כתובת שמתחילה ב-https://, או בחרו קבצים מהמכשיר");
  if (urls.length > 40) return fail("עד 40 קישורים בכל פעם");
  const id = await createJob(u.id, [...new Set(urls)], String(title || (ups.length && !urls.length ? "הקבצים שלי" : "")));
  if (ups.length) await addUploads(id, ups.map((f: any) => ({ pathname: f.pathname, name: String(f.name || "רצועה").slice(0, 120), size: Number(f.size) || 0 })));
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
       (exists (select 1 from sources s where s.job_id=j.id and s.status in ('needs_helper','listing')) or exists (select 1 from items i where i.job_id=j.id and i.included and i.status in ('waiting_helper','downloading','uploading_local'))) as helper,
       (select count(*)::int from items i where i.job_id=j.id and i.included and i.status in ('ready','error')) as done
     from jobs j where j.user_id=$1 order by j.created_at desc limit 30`,
    [u.id],
  );
  return json({ jobs });
}
