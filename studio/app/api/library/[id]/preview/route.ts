import { NextResponse } from "next/server";
import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { usableBy } from "@/lib/library";
import { isLibrarian } from "@/lib/track";
import { readStored, storedOf } from "@/lib/shelf-store";
import { r2SignedUrl } from "@/lib/r2";
import { resolveSource } from "@/lib/sources";

/**
 * A taste of a library card before adding it: its first track. A public audio link is played from its source;
 * otherwise our stored copy is sent. The page stops playing after 30 seconds. Members only, like the library.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser().catch(() => null);
  if (!u) return new NextResponse("login", { status: 401 });
  const { id } = await ctx.params;
  const r = await one(`select tracks, stored, links from library where id=$1 and ${usableBy(isLibrarian(u.email))}`, [id]);
  if (!r) return new NextResponse("not found", { status: 404 });
  const tracks = (typeof r.tracks === "string" ? JSON.parse(r.tracks) : r.tracks) || [];
  const first = tracks[0];
  // an http (not https) link is blocked on a secure page in some browsers: then our stored copy plays instead, if there is one
  if (first?.url && /^https?:\/\//.test(first.url) && !/youtu/.test(first.url) && (first.url.startsWith("https:") || !storedOf(r).length)) return NextResponse.redirect(first.url, 302);
  const s = storedOf(r)[0];
  if (!s) {
    // a card made of podcast links: the first episode the feed gives, straight from the podcast's own host
    const ep = tracks.length ? null : await firstEpisode(id, (typeof r.links === "string" ? JSON.parse(r.links) : r.links) || []);
    return ep ? NextResponse.redirect(ep, 302) : new NextResponse("no preview", { status: 404 });
  }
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

/** The first episode's audio link of a links card, looked up once and kept for a few hours on this server. */
const episodes = new Map<string, { url: string | null; at: number }>();
async function firstEpisode(id: string, links: string[]): Promise<string | null> {
  const hit = episodes.get(id);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.url;
  let url: string | null = null;
  for (const l of links.filter((x) => /^https?:\/\//.test(x) && !/youtu/.test(x))) {
    try {
      const res = await resolveSource(l);
      const first = res.kind === "online" ? res.items.find((it) => /^https?:\/\//.test(it.url) && !/youtu/.test(it.url)) : null;
      if (first) { url = first.url; break; }
    } catch (e) { console.error("preview feed", id, String((e as any)?.message || e).slice(0, 200)); }
  }
  episodes.set(id, { url, at: Date.now() });
  return url;
}
