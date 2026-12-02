import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { unpublish, setLinks } from "@/lib/library";

/** Removes an entry from the library (its owner, or the admin). Cards already added by others stay theirs. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const ok = await unpublish((await ctx.params).id, u.id, isAdmin(u.email));
  return ok ? json({ ok: true }) : fail("אין הרשאה", 403);
}

/** Admin: give an entry its source links (and optionally a new name or description). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  await setLinks((await ctx.params).id, String(b.links || "").split(/\s+/), b.title, b.about);
  return json({ ok: true });
}
