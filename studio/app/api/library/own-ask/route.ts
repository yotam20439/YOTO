import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { shouldAskOwn, answerOwn } from "@/lib/ownask";

/** Cards of my own (recordings, files) that aren't in the library, if it's time to ask about them. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ cards: await shouldAskOwn(u.id) });
}

/** {act:"later"} asks again in two weeks, {act:"no"} never again. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  await answerOwn(u.id, b.act === "no" ? "no" : "later");
  return json({ ok: true });
}
