import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { messageUser, settleReports } from "@/lib/moderation";

/** Admin: send a user a warning or a note (push + a notice on the site). Optionally take the reported card out at the same time. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.entryId && b.remove) await settleReports(u.id, String(b.entryId), "remove");
    await messageUser(u.id, String(b.userId || ""), String(b.text || ""), b.kind === "note" ? "note" : "warning", b.entryId ? String(b.entryId) : undefined);
  } catch (e: any) { return fail(e.message); }
  return json({ ok: true });
}
