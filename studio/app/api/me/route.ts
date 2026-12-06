import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { isConnected } from "@/lib/yoto";
import { one } from "@/lib/db";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const seen = await one("select helper_seen from users where id=$1", [u.id]);
  const fam = await (await import("@/lib/family")).familyOf(u.id);
  return json({ id: u.id, name: u.name, email: u.email, yoto: await isConnected(u.id), familyOwner: fam && fam.me === "member" ? fam.ownerName : null, helperOnline: Date.now() - Number(seen?.helper_seen || 0) < 30_000 });
}
