import { json, fail, originOf } from "@/lib/http";
import { q } from "@/lib/db";
import { publishOriginal, redoPart, deleteOriginal, kickOriginal, editOriginal, mixOriginal } from "@/lib/originals";
import { studioAdmin } from "../_admin";

export const maxDuration = 300;

/** {action}: "resume", "publish" (now), "redo" (one part again), "edit" (details or publishing time), "remix" (with the character's background again). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await studioAdmin();
  if (!u) return fail("אין הרשאה", 403);
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === "resume") {
      await q("update originals set status='queued', error=null where id=$1 and status in ('error','queued','draft')", [id]);
      kickOriginal(originOf(req), id);
      return json({ ok: true });
    }
    if (b.action === "publish") return json({ entry: await publishOriginal(id, u.id, originOf(req)) });
    if (b.action === "redo") { await redoPart(id, Number(b.idx), b.text, b.title); return json({ ok: true }); }
    if (b.action === "edit") { await editOriginal(id, b); return json({ ok: true }); }
    if (b.action === "remix") { await mixOriginal(id); return json({ ok: true }); }
    return fail("פעולה לא מוכרת");
  } catch (e: any) { return fail(e?.message || "נכשל"); }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  await deleteOriginal((await ctx.params).id);
  return json({ ok: true });
}
