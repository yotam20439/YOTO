import { iconPng, iconBytes } from "@/lib/art";
import { one } from "@/lib/db";

const cache = new Map<string, Uint8Array>();
const png = (b: Uint8Array) => new Response(b as any, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" } });

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await ctx.params).name).replace(/\.png$/, "");
  if (name.startsWith("p:")) return png(new Uint8Array(await iconBytes(name)));
  if (name.startsWith("y:")) {
    // an official Yoto icon: fetch once and serve it from here (so it shows in previews and the gallery)
    const id = name.slice(2);
    if (cache.has(id)) return png(cache.get(id)!);
    const row = await one("select url from yoto_icons where media_id=$1", [id]).catch(() => null);
    if (row?.url) {
      try {
        const r = await fetch(row.url, { signal: AbortSignal.timeout(10_000) });
        if (r.ok) { const b = new Uint8Array(await r.arrayBuffer()); if (cache.size < 3000) cache.set(id, b); return png(b); }
      } catch {}
      return Response.redirect(row.url, 302);
    }
    return png(new Uint8Array(iconPng("star")));
  }
  return png(new Uint8Array(iconPng(name)));
}
