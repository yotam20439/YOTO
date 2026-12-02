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
    const r = await addToUser(id, u.id);
    await track("library_add", { userId: u.id, meta: { entry: id } });
    kick(originOf(req), r.jobId);
    return json(r);
  } catch (e: any) {
    return fail(e?.message || "ההוספה נכשלה");
  }
}
