import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { isConnected } from "@/lib/yoto";
import { addToUser } from "@/lib/library";
import { kick } from "@/lib/kick";
import { track } from "@/lib/track";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!(await isConnected(u.id))) return fail("צריך לחבר קודם את חשבון ה-Yoto", 409);
  const id = (await ctx.params).id;
  try {
    const b = await req.json().catch(() => ({}));
    const only = Array.isArray(b.only) ? b.only.filter((x: any) => Number.isInteger(x) && x >= 0).slice(0, 100) : undefined;
    const r = await addToUser(id, u.id, only);
    await track("library_add", { userId: u.id, meta: { entry: id, only: only?.length } });
    kick(originOf(req), r.jobId);
    return json(r);
  } catch (e: any) {
    return fail(e?.message || "ההוספה נכשלה");
  }
}
