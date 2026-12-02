import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { setLike } from "@/lib/library";
import { track } from "@/lib/track";

/** ❤️ / un-❤️ a library card: {on: true|false}. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).id;
  const on = (await req.json().catch(() => ({}))).on !== false;
  try {
    const likes = await setLike(id, u.id, on);
    if (on) await track("library_like", { userId: u.id, meta: { entry: id } });
    return json({ likes, liked: on });
  } catch (e: any) {
    return fail(e?.message || "לא הצלחתי לשמור");
  }
}
