import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail, originOf } from "@/lib/http";
import { q } from "@/lib/db";
import { publishOriginal, redoPart, deleteOriginal, kickOriginal } from "@/lib/originals";

export const maxDuration = 300;
async function admin() { const u = await currentUser().catch(() => null); return u && isAdmin(u.email) ? u : null; }

/** {action}: "resume" (read what's left), "publish" (to the library), "redo" (one part again, maybe with new text). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await admin();
  if (!u) return fail("אין הרשאה", 403);
  const { id } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === "resume") {
      await q("update originals set status='queued', error=null where id=$1 and status in ('error','queued','draft')", [id]);
      kickOriginal(originOf(req), id);
      return json({ ok: true });
    }
    if (b.action === "publish") return json({ entry: await publishOriginal(id, u.id) });
    if (b.action === "redo") { await redoPart(id, Number(b.idx), b.text, b.title); return json({ ok: true }); }
    return fail("פעולה לא מוכרת");
  } catch (e: any) { return fail(e?.message || "נכשל"); }
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!(await admin())) return fail("אין הרשאה", 403);
  await deleteOriginal((await ctx.params).id);
  return json({ ok: true });
}
