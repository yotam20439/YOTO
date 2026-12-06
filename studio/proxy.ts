import { NextResponse, type NextRequest } from "next/server";

/** The old address keeps working: every visit to it moves to the same page on the new one (308 keeps POSTs as POSTs). */
const OLD = new Set(["yoto-studio.vercel.app", "myoto-five.vercel.app"]);
const NEW = "stud-yo.vercel.app";

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase();
  if (!OLD.has(host)) return NextResponse.next();
  // The PC helper has the address it was downloaded from baked in. A redirect can make it resend a POST without its body,
  // so its calls are answered right here instead of being sent on (it signs in with its key, not a cookie).
  if (req.nextUrl.pathname.startsWith("/api/helper")) return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${NEW}`);
  // pages (not API calls) get a mark, so an app installed from the old address can suggest reinstalling (for notifications on iPhone)
  if (!req.nextUrl.pathname.startsWith("/api/") && req.method === "GET") url.searchParams.set("oldapp", "1");
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: "/:path*" };
