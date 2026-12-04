import { NextResponse, type NextRequest } from "next/server";

/** The old address keeps working: every visit to it moves to the same page on the new one (308 keeps POSTs as POSTs). */
const OLD = new Set(["yoto-studio.vercel.app", "myoto-five.vercel.app"]);
const NEW = "stud-yo.vercel.app";

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase();
  if (!OLD.has(host)) return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${NEW}`);
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: "/:path*" };
