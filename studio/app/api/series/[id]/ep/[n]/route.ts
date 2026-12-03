import { NextResponse } from "next/server";
import { episodeTrack } from "@/lib/studio";
import { readStored } from "@/lib/shelf-store";

/** Public: one episode's audio (our own production), for the feed. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await ctx.params;
  const t = await episodeTrack(id, parseInt(n, 10));
  if (!t) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readStored(t.path);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "public, max-age=86400" } });
  } catch { return new NextResponse("not found", { status: 404 }); }
}
