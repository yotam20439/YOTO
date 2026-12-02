import { one } from "@/lib/db";
import { ogPng } from "@/lib/art";

/** The link-preview picture of a shared library card. Public on purpose: it holds only the cover and the name. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await one("select title, cover_png from library where id=$1 and not hidden", [(await ctx.params).id]);
  if (!r) return new Response("not found", { status: 404 });
  const png = await ogPng(r.title, r.cover_png || null);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=3600, s-maxage=86400" } });
}
