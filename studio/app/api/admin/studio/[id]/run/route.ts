import { currentUser, internalSecret } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail, originOf } from "@/lib/http";
import { runOriginal, kickOriginal } from "@/lib/originals";

export const maxDuration = 300;

/** One slice of reading aloud (background); continues itself until every part has audio. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const internal = req.headers.get("x-internal") === internalSecret();
  if (!internal) { const u = await currentUser().catch(() => null); if (!u || !isAdmin(u.email)) return fail("אין הרשאה", 403); }
  const { id } = await ctx.params;
  const more = await runOriginal(id);
  if (more) kickOriginal(originOf(req), id);
  return json({ more });
}
