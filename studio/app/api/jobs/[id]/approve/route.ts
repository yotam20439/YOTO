import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { approve } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { isConnected } from "@/lib/yoto";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  if (!(await isConnected(u.id))) return fail("צריך לחבר קודם את חשבון ה-Yoto", 409);
  const { cards } = await req.json();
  if (!Array.isArray(cards) || !cards.length) return fail("אין רצועות לאישור");
  try {
    await approve(id, u.id, cards);
  } catch (e: any) {
    return fail(e.message);
  }
  kick(originOf(req), id);
  return json({ ok: true });
}
