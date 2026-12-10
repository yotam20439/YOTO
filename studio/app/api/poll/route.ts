import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { POLL, pollOpen, myVote, vote } from "@/lib/poll";
import { track } from "@/lib/track";

/** The home page poll: whether it's open, its question and options, and the user's vote. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!pollOpen()) return json({ open: false });
  return json({ open: true, id: POLL.id, question: POLL.question, options: POLL.options, mine: await myVote(u.id) });
}

/** Vote, or change the vote: {choice}. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  try { await vote(u.id, String(b.choice || "")); }
  catch (e: any) { return fail(e.message || "לא הצלחנו לשמור", 400); }
  await track("poll_vote", { userId: u.id, meta: { poll: POLL.id, choice: b.choice } });
  return json({ ok: true });
}
