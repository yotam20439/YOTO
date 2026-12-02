import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { approve } from "@/lib/jobs";
import { kick } from "@/lib/kick";
import { isConnected } from "@/lib/yoto";
import { track } from "@/lib/track";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  if (!(await isConnected(u.id))) return fail("צריך לחבר קודם את חשבון ה-Yoto", 409);
  const { cards, share } = await req.json();
  if (!Array.isArray(cards) || !cards.length) return fail("אין רצועות לאישור");
  try {
    await approve(id, u.id, cards, !!share);
  } catch (e: any) {
    return fail(e.message);
  }
  await track("job_approve", { userId: u.id, meta: { job: id, cards: cards.length, tracks: cards.reduce((n: number, c: any) => n + (c.items?.length || 0), 0) } });
  kick(originOf(req), id);
  return json({ ok: true });
}
