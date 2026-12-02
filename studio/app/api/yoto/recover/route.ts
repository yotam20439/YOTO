import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { buildAuthorize } from "@/lib/yoto";
import { originOf } from "@/lib/http";

/** Forgot password: sign in with the Yoto account that was connected to the Studio account. */
export async function GET(req: Request) {
  const origin = originOf(req);
  const a = buildAuthorize(origin);
  (await cookies()).set("ys_oauth", JSON.stringify({ v: a.verifier, s: a.state, b: "/reset", m: "recover" }), { httpOnly: true, sameSite: "lax", secure: origin.startsWith("https"), path: "/", maxAge: 900 });
  return NextResponse.redirect(a.url);
}
