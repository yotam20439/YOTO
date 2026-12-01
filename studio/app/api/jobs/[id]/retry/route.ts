import { NextResponse } from "next/server";
import { requireUser, json, originOf } from "@/lib/http";
import { kick } from "@/lib/kick";
import { q } from "@/lib/db";

/** Retry failed tracks (and rebuild the cards they belong to). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const job = await q("select id from jobs where id=$1 and user_id=$2", [id, u.id]);
  if (!job.length) return json({ ok: false }, 404);
  const failed = await q("update items set status=case when kind='youtube' then 'waiting_helper' else 'pending' end, attempts=0, error='' where job_id=$1 and included and status='error' returning card_idx", [id]);
  const idx = [...new Set(failed.map((r) => r.card_idx))];
  if (idx.length) await q("update cards set status='planned' where job_id=$1 and idx = any($2::int[])", [id, idx]);
  await q("update jobs set status='processing' where id=$1", [id]);
  kick(originOf(req), id);
  return json({ ok: true, retried: failed.length });
}
