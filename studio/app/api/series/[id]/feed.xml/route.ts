import { seriesFeed, feedSig } from "@/lib/studio";

/** A series as a podcast feed, read by our own server for cards that follow it: only with the signature in its link. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id;
  if (new URL(req.url).searchParams.get("k") !== feedSig(id)) return new Response("not found", { status: 404 });
  const x = await seriesFeed(id);
  if (!x) return new Response("not found", { status: 404 });
  return new Response(x, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
