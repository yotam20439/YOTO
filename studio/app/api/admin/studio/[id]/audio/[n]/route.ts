import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { one } from "@/lib/db";
import { readStored } from "@/lib/shelf-store";

/** Listen to one part of a production (admin only). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  const u = await currentUser().catch(() => null);
  if (!u || !isAdmin(u.email)) return new NextResponse("forbidden", { status: 403 });
  const { id, n } = await ctx.params;
  const r = await one("select tracks from originals where id=$1", [id]);
  const t = ((typeof r?.tracks === "string" ? JSON.parse(r.tracks) : r?.tracks) || [])[Number(n)];
  if (!t) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readStored(t.path);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "private, max-age=600" } });
  } catch { return new NextResponse("not found", { status: 404 }); }
}
