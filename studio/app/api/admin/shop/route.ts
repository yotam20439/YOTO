import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { getShop, cleanShop, saveShop, shopClicks } from "@/lib/shop";

/** Admin: the affiliate page's items and whether it's open to everyone. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json({ ...(await getShop()), clicks: await shopClicks() });
}
export async function PUT(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const s = cleanShop(await req.json().catch(() => ({})));
  if (typeof s === "string") return fail(s);
  await saveShop(s);
  return json({ ok: true, ...s });
}
