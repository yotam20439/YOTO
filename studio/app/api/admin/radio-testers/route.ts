import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { invite, overview, remove } from "@/lib/radio-test";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json(await overview());
}
/** {invite: true, userId | email, text} invites one person · {remove: userId} takes them out of the test. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.remove) { await remove(String(b.remove)); return json({ ok: true }); }
    if (b.invite) return json({ name: await invite({ userId: b.userId ? String(b.userId) : undefined, email: b.email }, String(b.text || "")) });
    return fail("בקשה לא מוכרת");
  } catch (e: any) { return fail(e.message || "נכשל"); }
}
