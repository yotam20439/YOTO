import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { familyOf, createInvite, leaveFamily, removeMember } from "@/lib/family";
import { isConnected } from "@/lib/yoto";
import { siteUrl } from "@/lib/site";
import { track } from "@/lib/track";

export async function GET(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const f = await familyOf(u.id);
  return json({ family: f ? { ...f, members: f.members.map((m) => ({ ...m, me: m.id === u.id })) } : null, yoto: await isConnected(u.id) });
}

/** {action: "invite" | "leave" | "remove", userId?} */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === "invite") {
      const token = await createInvite(u.id);
      await track("family_invite", { userId: u.id });
      return json({ link: `${siteUrl(new URL(req.url).origin)}/family/${token}` });
    }
    if (b.action === "leave") { await leaveFamily(u.id); await track("family_leave", { userId: u.id }); return json({ ok: true }); }
    if (b.action === "remove") { await removeMember(u.id, String(b.userId || "")); await track("family_remove", { userId: u.id, meta: { user: b.userId } }); return json({ ok: true }); }
    return fail("פעולה לא מוכרת");
  } catch (e: any) { return fail(e.message); }
}
