import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { usableBy } from "@/lib/library";
import { isLibrarian } from "@/lib/track";
import { readStored, storedOf } from "@/lib/shelf-store";
import { r2SignedUrl } from "@/lib/r2";

/**
 * A taste of a library card before adding it: its first track. A public audio link is played from its source;
 * otherwise our stored copy is sent. The page stops playing after 30 seconds. Members only, like the library.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser().catch(() => null);
  if (!u) return new NextResponse("login", { status: 401 });
  const { id } = await ctx.params;
  const r = await one(`select tracks, stored from library where id=$1 and ${usableBy(isLibrarian(u.email))}`, [id]);
  if (!r) return new NextResponse("not found", { status: 404 });
  const tracks = (typeof r.tracks === "string" ? JSON.parse(r.tracks) : r.tracks) || [];
  const first = tracks[0];
  if (first?.url && /^https?:\/\//.test(first.url) && !/youtu/.test(first.url)) return NextResponse.redirect(first.url, 302);
  const s = storedOf(r)[0];
  if (!s) return new NextResponse("no preview", { status: 404 });
  // a copy in R2 is played straight from R2 through a short-lived link: phones (iPhone above all) need byte ranges to play
  // audio, and a function can't send back more than 4.5MB, so sending the whole file from here failed for many cards
  if (s.path.startsWith("r2:")) {
    try {
      const res = NextResponse.redirect(await r2SignedUrl(s.path.slice(3)), 302);
      res.headers.set("Cache-Control", "no-store");
      return res;
    } catch (e) {
      console.error("preview r2 link", id, e);
      return new NextResponse("no preview", { status: 404 });
    }
  }
  try {
    const buf = await readStored(s.path);
    const type = buf.toString("latin1", 4, 8) === "ftyp" ? "audio/mp4" : buf.toString("latin1", 0, 4) === "OggS" ? "audio/ogg" : "audio/mpeg";
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": type, "Content-Length": String(buf.length), "Cache-Control": "private, max-age=86400" } });
  } catch {
    return new NextResponse("no preview", { status: 404 });
  }
}
