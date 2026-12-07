import { NextResponse } from "next/server";
import { audioSig, requestAudio } from "@/lib/personal";
import { readStored } from "@/lib/shelf-store";

/** A personal card's audio: only with the signature in its link, which our own server uses to build the family's card. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string; n: string }> }) {
  const { id, n } = await ctx.params;
  const i = parseInt(n, 10);
  if (!Number.isFinite(i) || new URL(req.url).searchParams.get("k") !== audioSig(id, i)) return new NextResponse("not found", { status: 404 });
  const t = await requestAudio(id, i);
  if (!t) return new NextResponse("not found", { status: 404 });
  try {
    const buf = await readStored(t.path);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "private, no-store" } });
  } catch { return new NextResponse("not found", { status: 404 }); }
}
