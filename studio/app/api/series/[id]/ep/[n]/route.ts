import { NextResponse } from "next/server";
import { episodeTrack, episodeSig } from "@/lib/studio";
import { readStored } from "@/lib/shelf-store";

/** One episode's audio (our own production): only with the signature in the feed's link, which our server uses to build cards. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await ctx.params;
  if (new URL(req.url).searchParams.get("k") !== episodeSig(id, parseInt(n, 10))) return new NextResponse("not found", { status: 404 });
  const t = await episodeTrack(id, parseInt(n, 10));
  if (!t) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readStored(t.path);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "public, max-age=86400" } });
  } catch { return new NextResponse("not found", { status: 404 }); }
}
