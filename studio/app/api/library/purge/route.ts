import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { purgeHidden } from "@/lib/library";

/** Admin: remove all hidden library cards. */
export async function POST() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json({ removed: await purgeHidden() });
}
