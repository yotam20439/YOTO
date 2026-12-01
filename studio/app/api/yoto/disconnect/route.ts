import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { disconnect } from "@/lib/yoto";

export async function POST() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  await disconnect(u.id);
  return json({ ok: true });
}
