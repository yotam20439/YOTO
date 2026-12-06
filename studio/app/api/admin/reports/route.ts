import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { settleReports } from "@/lib/moderation";

/** Admin: a reported card is fine ("ok": back in the library) or comes out ("remove"). */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const { entryId, action } = await req.json().catch(() => ({}));
  if (!["ok", "remove"].includes(action)) return fail("פעולה לא מוכרת");
  try { await settleReports(u.id, String(entryId || ""), action); } catch (e: any) { return fail(e.message, 404); }
  return json({ ok: true });
}
