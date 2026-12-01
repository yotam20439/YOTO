import { after } from "next/server";
import { internalSecret, currentUser } from "@/lib/auth";
import { tick, recover } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { json, fail, originOf } from "@/lib/http";
import { one } from "@/lib/db";

export const maxDuration = 300;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const internal = req.headers.get("x-internal") === internalSecret();
  if (!internal) {
    const u = await currentUser();
    if (!u || !(await one("select 1 from jobs where id=$1 and user_id=$2", [id, u.id]))) return fail("forbidden", 403);
  }
  const origin = originOf(req);
  after(async () => {
    await recover(id);
    const more = await tick(id);
    if (more) kick(origin, id);
  });
  return json({ ok: true }, 202);
}
