import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { vote, fulfil, removeRequest } from "@/lib/requests";
import { offerForRequest } from "@/lib/gifts";
import { isLibrarian, track } from "@/lib/track";

/** {vote: true|false} – "me too"; {entryId} – this library card answers the request; {giftCard} – send my own card privately. */
export async function POST(req: Request, ctx: { params: Promise<{ rid: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).rid;
  const b = await req.json().catch(() => ({}));
  try {
    // {giftCard, own}: send one of my own cards privately to the people who asked (it doesn't go to the library)
    if (b.giftCard) { const sent = await offerForRequest(u.id, id, String(b.giftCard), b.own === true); await track("request_gift", { userId: u.id, meta: { id, card: b.giftCard, sent } }); return json({ ok: true, sent }); }
    if (b.entryId) { await fulfil(u.id, id, String(b.entryId)); await track("library_request_done", { userId: u.id, meta: { id, entry: b.entryId } }); return json({ ok: true }); }
    return json({ votes: await vote(u.id, id, b.vote !== false) });
  } catch (e: any) { return fail(e?.message || "לא הצלחתי לשמור"); }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ rid: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return (await removeRequest(u.id, (await ctx.params).rid, isLibrarian(u.email))) ? json({ ok: true }) : fail("אין הרשאה", 403);
}
