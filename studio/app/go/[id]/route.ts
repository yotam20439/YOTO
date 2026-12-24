import { NextResponse } from "next/server";
import { getShop, countClick } from "@/lib/shop";
import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";

/** An affiliate link from /shop: counts the click (not the admin's own) and sends the visitor to the store. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getShop();
  const it = s.items.find((x) => x.id === id && x.url);
  const u = await currentUser().catch(() => null);
  const admin = !!u && isAdmin(u.email);
  if (!it || (!s.open && !admin) || (!it.on && !admin)) return new Response(null, { status: 302, headers: { Location: "/shop", "Cache-Control": "no-store" } }); // relative: behind the proxy req.url is the inner address
  if (!admin) await countClick(id);
  return NextResponse.redirect(it.url, { status: 302, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" } });
}
