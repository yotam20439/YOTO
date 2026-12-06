import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { q } from "@/lib/db";

/** The user read a message from the admin ("got it"). */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await req.json().catch(() => ({}));
  await q("update user_msgs set read_at=now() where id=$1 and user_id=$2 and read_at is null", [Number(id) || 0, u.id]);
  return json({ ok: true });
}
