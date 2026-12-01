import { iconPng } from "@/lib/art";

export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  return new Response(new Uint8Array(iconPng(name.replace(/\.png$/, ""))), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" } });
}
