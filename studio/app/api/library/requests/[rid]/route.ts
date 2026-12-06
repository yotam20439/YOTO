import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { vote, fulfil, removeRequest } from "@/lib/requests";
import { isLibrarian, track } from "@/lib/track";

/** {vote: true|false} – "me too"; {entryId} – this library card answers the request. */
export async function POST(req: Request, ctx: { params: Promise<{ rid: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).rid;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.entryId) { await fulfil(u.id, id, String(b.entryId)); await track("library_request_done", { userId: u.id, meta: { id, entry: b.entryId } }); return json({ ok: true }); }
    return json({ votes: await vote(u.id, id, b.vote !== false) });
  } catch (e: any) { return fail(e?.message || "לא הצלחתי לשמור"); }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ rid: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return (await removeRequest(u.id, (await ctx.params).rid, isLibrarian(u.email))) ? json({ ok: true }) : fail("אין הרשאה", 403);
}
