import { libraryCover } from "@/lib/library";
import { currentUser } from "@/lib/auth";
import { isLibrarian } from "@/lib/track";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id;
  let b64 = await libraryCover(id);
  let open = true;
  if (!b64) {
    // a card the admin hid: its cover only for the admin, and not kept in shared caches
    const u = await currentUser().catch(() => null);
    if (u && isLibrarian(u.email)) { b64 = await libraryCover(id, true); open = false; }
  }
  if (!b64) return new Response("not found", { status: 404 });
  const b = Buffer.from(b64, "base64");
  const type = b[0] === 0x89 ? "image/png" : b[0] === 0xff ? "image/jpeg" : b[0] === 0x52 ? "image/webp" : "image/png";
  return new Response(new Uint8Array(b), { headers: { "Content-Type": type, "Cache-Control": open ? "public, max-age=300, s-maxage=300" : "private, no-store" } });
}
