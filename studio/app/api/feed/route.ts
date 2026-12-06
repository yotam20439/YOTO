import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { feedFor, dismiss } from "@/lib/feed";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ items: await feedFor(u.id) });
}

/** Cards swiped away (they don't come back). */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { keys } = await req.json().catch(() => ({}));
  if (Array.isArray(keys)) await dismiss(u.id, keys.map(String));
  return json({ ok: true });
}
