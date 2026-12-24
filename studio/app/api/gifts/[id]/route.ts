import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { isConnected } from "@/lib/yoto";
import { giftFor, acceptGift, declineGift } from "@/lib/gifts";
import { kick } from "@/lib/kick";
import { track } from "@/lib/track";

/** A card someone sent me privately: see it, take it ({accept: true}) or turn it down ({decline: true}). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const g = await giftFor(u.id, (await ctx.params).id);
  return g ? json(g) : fail("ההצעה לא נמצאה", 404);
}
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).id;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.decline) { await declineGift(u.id, id); return json({ ok: true }); }
    if (!(await isConnected(u.id))) return fail("צריך לחבר קודם את חשבון ה-Yoto", 409);
    const jobId = await acceptGift(u.id, id);
    await track("gift_accept", { userId: u.id, meta: { id } });
    kick(originOf(req), jobId);
    return json({ jobId });
  } catch (e: any) { return fail(e?.message || "ההוספה נכשלה"); }
}
