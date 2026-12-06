import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin, track } from "@/lib/track";
import { makeResetLink } from "@/lib/auth";
import { siteUrl } from "@/lib/site";

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const { userId } = await req.json().catch(() => ({}));
  try {
    const t = await makeResetLink(String(userId || ""));
    await track("reset_link", { userId: u.id, meta: { user: userId } });
    return json({ link: `${siteUrl(new URL(req.url).origin)}/reset/link/${t}` });
  } catch (e: any) { return fail(e.message); }
}
