import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { track } from "@/lib/track";
import { YotoAuthError } from "@/lib/yoto";

export const maxDuration = 60; // one card's check may read its podcast feed

/** The person's cards that can take the new podcast-picture cover (offered, never changed without their press). */
export async function GET(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { eligibleCards } = await import("@/lib/podcast-art");
  const card = new URL(req.url).searchParams.get("card") || undefined;
  return json({ cards: await eligibleCards(u.id, card) });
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
