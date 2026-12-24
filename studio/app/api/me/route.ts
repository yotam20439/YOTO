import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { isConnected, yotoAccount } from "@/lib/yoto";
import { one } from "@/lib/db";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const seen = await one("select helper_seen from users where id=$1", [u.id]);
  const fam = await (await import("@/lib/family")).familyOf(u.id);
  // cards found in Yoto when it was first connected, not brought in yet (the offer on the home page)
  const waiting = Number((await one("select v from kv where k=$1", [`yimpn_${u.id}`]))?.v || 0);
  return json({ id: u.id, name: u.name, email: u.email, yoto: await isConnected(u.id), yotoAccount: await yotoAccount(u.id).catch(() => null), familyOwner: fam && fam.me === "member" ? fam.ownerName : null, yotoWaiting: waiting, askEmail: await (await import("@/lib/mail")).shouldAsk(u.id).catch(() => false), helperOnline: Date.now() - Number(seen?.helper_seen || 0) < 30_000 });
}
