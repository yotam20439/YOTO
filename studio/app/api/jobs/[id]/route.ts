import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { jobView } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { q } from "@/lib/db";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const v = await jobView(id, u.id);
  if (!v) return fail("לא נמצא", 404);
  // keep things moving while someone is watching (the server also schedules itself)
  if (["resolving", "processing"].includes(v.job.status)) kick(originOf(req), id);
  return json(v);
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  await q("delete from jobs where id=$1 and user_id=$2 and status in ('resolving','review','empty')", [id, u.id]);
  return json({ ok: true });
}
