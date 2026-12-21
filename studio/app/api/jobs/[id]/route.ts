import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { jobView, dropUpload } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { q, one } from "@/lib/db";
import { track } from "@/lib/track";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const v = await jobView(id, u.id);
  if (!v) return fail("לא נמצא", 404);
  // keep things moving while someone is watching (the server also schedules itself)
  if (["resolving", "processing"].includes(v.job.status)) kick(originOf(req), id);
  // opening a draft counts as using it: drafts left unopened for 14 days are cleaned up (lib/cleanup.ts)
  if (v.job.status === "review") await q("update jobs set updated_at=now() where id=$1 and updated_at < now() - interval '1 hour'", [id]).catch(() => {});
  return json(v);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const job = await one("select status from jobs where id=$1 and user_id=$2", [id, u.id]);
  if (!job) return fail("לא נמצא", 404);
  if (job.status === "done") return fail("הכרטיס כבר מוכן. אפשר למחוק אותו מעמוד הכרטיס.");
  // cancel at any stage: files waiting here are removed; cards that already reached Yoto stay (and stay editable)
  for (const r of await q("select i.url from items i where i.job_id=$1 and i.url like 'blob:%' and (i.card_idx is null or i.card_idx not in (select idx from cards where job_id=$1 and status='done'))", [id])) dropUpload(r.url);
  const made = await one("select count(*)::int as n from cards where job_id=$1 and status='done'", [id]);
  if (Number(made?.n)) {
    await q("delete from cards where job_id=$1 and status<>'done'", [id]);
    await q("update items set included=false where job_id=$1 and card_idx not in (select idx from cards where job_id=$1)", [id]);
    await q("update jobs set status='done', updated_at=now() where id=$1", [id]);
  } else {
    await q("delete from jobs where id=$1 and user_id=$2", [id, u.id]);
  }
  await track("job_cancel", { userId: u.id, meta: { status: job.status, kept: Number(made?.n) || 0 } });
  return json({ ok: true });
}
