import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { q, one } from "@/lib/db";
import { isAdmin, track } from "@/lib/track";

/** Admin: block a user (signed out, can't sign in, their library cards hidden), or unblock. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const { id, on } = await req.json().catch(() => ({}));
  const t = await one("select id, email from users where id=$1", [String(id || "")]);
  if (!t) return fail("לא נמצא", 404);
  if (isAdmin(t.email)) return fail("אי אפשר לחסום מנהל");
  await q("update users set blocked=$2 where id=$1", [t.id, !!on]);
  if (on) await q("update library set hidden=true, hidden_by=null where owner=$1", [t.id]);
  await track(on ? "user_block" : "user_unblock", { userId: u.id, meta: { user: t.id } });
  return json({ ok: true });
}
