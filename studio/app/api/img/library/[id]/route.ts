import { libraryCover } from "@/lib/library";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const b64 = await libraryCover((await ctx.params).id);
  if (!b64) return new Response("not found", { status: 404 });
  const b = Buffer.from(b64, "base64");
  const type = b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b[0] === 0x52 ? "image/webp" : "image/png";
  return new Response(new Uint8Array(b), { headers: { "Content-Type": type, "Cache-Control": "public, max-age=300" } });
}
