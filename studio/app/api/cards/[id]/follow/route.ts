import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { setFollow, checkCard } from "@/lib/follow";
import { kick } from "@/lib/kick";
import { one } from "@/lib/db";
import { track } from "@/lib/track";

/** 🔔 Follow a podcast card ({on}): new episodes join the card by themselves. Turning it on checks right away. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).id;
  const on = (await req.json().catch(() => ({}))).on !== false;
  try {
    await setFollow(u.id, id, on);
    let added = 0;
    if (on) {
      added = await checkCard(id);
      if (added) kick(originOf(req), (await one("select job_id from cards where id=$1", [id]))!.job_id);
      await track("card_follow", { userId: u.id, meta: { card: id, added } });
    }
    return json({ follow: on, added });
  } catch (e: any) {
    return fail(e?.message || "לא הצלחתי לשמור");
  }
}
