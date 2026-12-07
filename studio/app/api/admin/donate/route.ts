import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { donateUrl, setDonateUrl } from "@/lib/support";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const clicks = await (await import("@/lib/db")).one("select count(*)::int as n from events where type='donate_click' and ts > now() - interval '30 days'");
  return json({ url: await donateUrl(), clicks30: Number(clicks?.n || 0) });
}

/** {url}: the payment link shown on the support page ("" removes it, and the button disappears). */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try { return json({ url: await setDonateUrl(String(b.url || "")) }); } catch (e: any) { return fail(e.message); }
}
