import { NextResponse } from "next/server";
import { one } from "@/lib/db";
import { readStored } from "@/lib/shelf-store";
import { studioAdmin } from "../../../_admin";

/** Listen to one part of a production, or the mixed episode (n = "mix"). Admin only. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  if (!(await studioAdmin())) return new NextResponse("forbidden", { status: 403 });
  const { id, n } = await ctx.params;
  const r = await one("select tracks, mixed from originals where id=$1", [id]);
  const p = (v: any) => (typeof v === "string" ? JSON.parse(v) : v);
  const t = n === "mix" ? p(r?.mixed) : (p(r?.tracks) || [])[Number(n)];
  if (!t) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readStored(t.path);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "private, max-age=600" } });
  } catch { return new NextResponse("not found", { status: 404 }); }
}
