import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { track } from "@/lib/track";
import { YotoAuthError } from "@/lib/yoto";

export const maxDuration = 60;

/** The person's cards that can take the new podcast-picture cover (offered, never changed without their press). */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { eligibleCards } = await import("@/lib/podcast-art");
  return json({ cards: await eligibleCards(u.id) });
}

/** Switches one card to the new cover: only its cover changes, in Yoto and on the site. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const cardId = String(b.cardId || "");
  const { switchCover, NotEligible } = await import("@/lib/podcast-art");
  try {
    await switchCover(u.id, cardId);
  } catch (e: any) {
    if (e instanceof NotEligible) return fail(e.message);
    if (e instanceof YotoAuthError) return fail("צריך לחבר מחדש את Yoto כדי להחליף כריכה", 401);
    console.error("podcast cover switch", cardId, e);
    return fail("לא הצלחנו להחליף את הכריכה. הכרטיס נשאר כמו שהיה.");
  }
  await track("podcast_cover_switch", { userId: u.id, meta: { cardId } });
  return json({ ok: true });
}
