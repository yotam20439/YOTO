import { libraryCover } from "@/lib/library";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const b64 = await libraryCover((await ctx.params).id);
  if (!b64) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(b64, "base64")), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=300" } });
}
