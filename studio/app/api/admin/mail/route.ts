import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { mailStats, askRound, sendTest, starterRound } from "@/lib/mail";

export const maxDuration = 120;

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json(await mailStats());
}

/** {act:"test"}: a sample to the admin. {act:"ask"}: the one-time question (with ready cards) to those who didn't agree yet. {act:"starters"}: run the daily round now. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.act === "test") { await sendTest(u.id); return json({ ok: true }); }
    if (b.act === "ask") return json({ sent: await askRound() });
    if (b.act === "starters") return json({ sent: await starterRound() });
    return fail("פעולה לא מוכרת");
  } catch (e: any) { return fail(e.message || "השליחה נכשלה"); }
}
