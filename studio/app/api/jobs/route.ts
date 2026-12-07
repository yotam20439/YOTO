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
  const given = (Array.isArray(files) ? files : []).filter((f: any) => typeof f?.pathname === "string");
  // recordings grandparents sent me through a recording link are mine to use too
  const recs = await q("select pathname, title from invite_recs where user_id=$1 and status='new' and pathname = any($2::text[])", [u.id, given.map((f: any) => f.pathname)]);
  const mineRec = new Map(recs.map((r) => [r.pathname as string, r.title as string]));
  const ups = given.filter((f: any) => f.pathname.startsWith(`u/${u.id}/`) || mineRec.has(f.pathname)).slice(0, 100);
  const urls = String(links || "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
  if (!urls.length && !ups.length) return fail("לא מצאתי קישורים. הדביקו כתובת שמתחילה ב-https://, או בחרו קבצים מהמכשיר");
  if (urls.length > 40) return fail("עד 40 קישורים בכל פעם");
  // content whose owners asked not to be used here
  const { blockedLinks, isBlockedTrack, BLOCKED_MSG } = await import("@/lib/blocked");
  if (blockedLinks(urls).length || (ups.length && !urls.length && ups.every((f: any) => isBlockedTrack(String(f.name || ""))))) {
    await track("blocked_link", { userId: u.id, meta: { n: blockedLinks(urls).length } });
    return NextResponse.json({ error: BLOCKED_MSG, blocked: true }, { status: 451 });
  }
  // YouTube can't be downloaded through the site (only the owner's own helper still can)
  const { isYouTube } = await import("@/lib/sources");
  if (urls.some(isYouTube) && !(await import("@/lib/track")).isOwner(u.email))
    return fail("אי אפשר להוסיף תוכן מיוטיוב: האתר לא מוריד מיוטיוב. אפשר לחפש את אותו תוכן במקורות אחרים, או להעלות קבצים שלכם.");
  const id = await createJob(u.id, [...new Set(urls)], String(title || (ups.length && !urls.length ? "הקבצים שלי" : "")));
  if (mineRec.size) await q("update invite_recs set status='used' where user_id=$1 and pathname = any($2::text[])", [u.id, ups.map((f: any) => f.pathname).filter((p: string) => mineRec.has(p))]);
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
