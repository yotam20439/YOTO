import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isLibrarian } from "@/lib/track";
import { setHidden, setLinks, reviewEntry } from "@/lib/library";
import { isAge } from "@/lib/ages";
import { isTag } from "@/lib/tags";
import { q, one } from "@/lib/db";

/** Hides an entry from the library (its owner, or the admin); it can be shown again. Cards already added by others stay theirs. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const ok = await setHidden((await ctx.params).id, u.id, isLibrarian(u.email), true);
  return ok ? json({ ok: true }) : fail("אין הרשאה", 403);
}

/** Admin: give an entry its source links (and optionally a new name or description). */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const id = (await ctx.params).id;
  if (typeof b.approve === "boolean") {
    // the admin's decision on a card waiting for approval
    if (!isLibrarian(u.email)) return fail("אין הרשאה", 403);
    const ok = await reviewEntry(u.id, id, b.approve, typeof b.reason === "string" ? b.reason : null, typeof b.note === "string" ? b.note : null);
    return ok ? json({ ok: true }) : fail("הכרטיס כבר לא מחכה לאישור", 409);
  }
  if (b.hidden === false) {
    // show a card that was hidden with the hide button again
    const ok = await setHidden(id, u.id, isLibrarian(u.email), false);
    return ok ? json({ ok: true }) : fail("את הכרטיס הזה אי אפשר להחזיר לספרייה", 403);
  }
  if (Array.isArray(b.ages)) {
    // the ages a card fits: its owner or the admin; an empty list goes back to guessing from the name
    const e = await one("select owner from library where id=$1", [id]);
    if (!e || (e.owner !== u.id && !isLibrarian(u.email))) return fail("אין הרשאה", 403);
    const ages = b.ages.filter(isAge);
    await q("update library set ages=$2 where id=$1", [id, ages.length ? JSON.stringify(ages) : null]);
    return json({ ok: true });
  }
  if (Array.isArray(b.tags)) {
    // topics, the same way: an empty list goes back to guessing
    const e = await one("select owner from library where id=$1", [id]);
    if (!e || (e.owner !== u.id && !isLibrarian(u.email))) return fail("אין הרשאה", 403);
    const tags = b.tags.filter(isTag);
    await q("update library set tags=$2 where id=$1", [id, tags.length ? JSON.stringify(tags) : null]);
    return json({ ok: true });
  }
  if (!isLibrarian(u.email)) return fail("אין הרשאה", 403);
  if (typeof b.pick === "boolean") { await q("update library set pick=$2 where id=$1", [id, b.pick]); return json({ ok: true }); }
  await setLinks((await ctx.params).id, String(b.links || "").split(/\s+/), b.title, b.about);
  return json({ ok: true });
}
