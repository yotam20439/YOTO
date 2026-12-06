import { NextResponse } from "next/server";
import { openResetLink } from "@/lib/auth";

/** The reset link the admin sent: opens the "new password" page. */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const ok = await openResetLink((await ctx.params).token);
  return NextResponse.redirect(new URL(ok ? "/reset" : "/reset?expired=1", req.url));
}
