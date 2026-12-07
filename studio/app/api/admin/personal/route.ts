import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { adminList, adminSet, deliver, invite } from "@/lib/personal";

export const maxDuration = 30;

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json(await adminList());
}

/** {invite: email} invites a family · {id, status?, note?} (status "uninvite" takes an unused invitation back) · {id, deliver: originalId} sends the production to the family's Yoto. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.invite) return json(await invite(String(b.invite)));
    if (!b.id) return fail("חסרה בקשה");
    if (b.deliver) return json({ jobId: await deliver(String(b.id), String(b.deliver), originOf(req)) });
    await adminSet(String(b.id), { status: b.status, note: b.note });
    return json({ ok: true });
  } catch (e: any) { return fail(e.message || "נכשל"); }
}
