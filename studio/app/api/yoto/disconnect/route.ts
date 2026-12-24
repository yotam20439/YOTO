import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { requireUser, json, originOf } from "@/lib/http";
import { disconnect } from "@/lib/yoto";

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  await disconnect(u.id);
  // the next connection shows Yoto's sign-in page, instead of going straight back to the same account
  (await cookies()).set("ys_yoto_pick", "1", { httpOnly: true, sameSite: "lax", secure: originOf(req).startsWith("https"), path: "/", maxAge: 86400 });
  return json({ ok: true });
}
