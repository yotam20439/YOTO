import { seriesFeed } from "@/lib/studio";

/** Public: a series as a podcast feed (what cards following the series read). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const x = await seriesFeed((await ctx.params).id);
  if (!x) return new Response("not found", { status: 404 });
  return new Response(x, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
