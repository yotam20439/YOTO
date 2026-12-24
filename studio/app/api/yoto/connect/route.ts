import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { currentUser } from "@/lib/auth";
import { buildAuthorize } from "@/lib/yoto";
import { originOf } from "@/lib/http";

export async function GET(req: Request) {
  const u = await currentUser();
  const origin = originOf(req);
  if (!u) return NextResponse.redirect(`${origin}/`);
  const p = new URL(req.url).searchParams;
  const back = p.get("back") || "/home";
  // ?switch=1, or the first connection after disconnecting: let the person choose which Yoto account
  const a = buildAuthorize(origin, p.get("switch") === "1" || !!(await cookies()).get("ys_yoto_pick"));
  (await cookies()).set("ys_oauth", JSON.stringify({ v: a.verifier, s: a.state, b: back.startsWith("/") && !back.startsWith("//") ? back : "/home" }), { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/", maxAge: 900 });
  return NextResponse.redirect(a.url);
}
