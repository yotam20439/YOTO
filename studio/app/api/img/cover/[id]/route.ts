import { currentUser } from "@/lib/auth";
import { one } from "@/lib/db";
import { isAdmin } from "@/lib/track";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return new Response("unauthorized", { status: 401 });
  const { id } = await ctx.params;
  const ids = await (await import("@/lib/family")).familyIds(u.id);
  const c = isAdmin(u.email) ? await one("select cover_png from cards where id=$1", [id]) : await one("select cover_png from cards where id=$1 and user_id = any($2)", [id, ids]);
  if (!c?.cover_png) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(Buffer.from(c.cover_png, "base64")), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
