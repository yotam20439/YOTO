import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { invite, inviteMany, activeUsers, overview, remove } from "@/lib/radio-test";

/** ?active=7|30|90: the users who were on the site lately, to pick testers from. Otherwise the testers and their feedback. */
export async function GET(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const active = new URL(req.url).searchParams.get("active");
  if (active) return json({ users: await activeUsers(Number(active)) });
  return json(await overview());
}
/** {invite: true, userId | email, text} invites one person · {invite: true, userIds: [...], text} several · {remove: userId} takes them out of the test. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.remove) { await remove(String(b.remove)); return json({ ok: true }); }
    if (b.invite && Array.isArray(b.userIds)) return json({ results: await inviteMany(b.userIds, String(b.text || "")) });
    if (b.invite) return json(await invite({ userId: b.userId ? String(b.userId) : undefined, email: b.email }, String(b.text || "")));
    return fail("בקשה לא מוכרת");
  } catch (e: any) { return fail(e.message || "נכשל"); }
}
