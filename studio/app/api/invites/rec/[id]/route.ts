import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { one, q } from "@/lib/db";
import { readRecording, dropRecording } from "@/lib/invites";

/** Listen to a recording someone sent me (only mine). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const r = await one("select pathname from invite_recs where id=$1 and user_id=$2", [(await ctx.params).id, u.id]);
  if (!r) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readRecording(r.pathname);
    const head = buf.toString("latin1", 0, 4);
    const type = head === "RIFF" ? "audio/wav" : buf.toString("latin1", 4, 8) === "ftyp" ? "audio/mp4" : head === "OggS" ? "audio/ogg" : head === "\x1aE\xdf\xa3" ? "audio/webm" : "audio/mpeg";
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": type, "Content-Length": String(buf.length), "Cache-Control": "private, max-age=3600" } });
  } catch {
    return new NextResponse("not found", { status: 404 });
  }
}

/** I don't want this recording: it's deleted. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const r = await one("update invite_recs set status='dismissed' where id=$1 and user_id=$2 and status='new' returning pathname", [(await ctx.params).id, u.id]);
  if (r) await dropRecording(r.pathname);
  return json({ ok: true });
}
