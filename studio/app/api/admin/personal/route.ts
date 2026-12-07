import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { adminList, adminSet, deliver, setCap } from "@/lib/personal";

export const maxDuration = 30;

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json(await adminList());
}

/** {id, status?, note?} · {id, deliver: originalId} sends the production to the family's Yoto · {cap} open requests allowed. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.cap !== undefined) return json({ cap: await setCap(b.cap) });
    if (!b.id) return fail("חסרה בקשה");
    if (b.deliver) return json({ jobId: await deliver(String(b.id), String(b.deliver), originOf(req)) });
    await adminSet(String(b.id), { status: b.status, note: b.note });
    return json({ ok: true });
  } catch (e: any) { return fail(e.message || "נכשל"); }
}
