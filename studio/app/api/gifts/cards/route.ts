import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { giftableCards } from "@/lib/gifts";

/** My own cards that can be sent privately to someone who asked for them. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ cards: await giftableCards(u.id) });
}
