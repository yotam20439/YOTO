import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin, track } from "@/lib/track";
import { q, one } from "@/lib/db";
import { deleteCard, YotoAuthError } from "@/lib/yoto";

/**
 * Admin: removes a user's card that uses content that isn't theirs to use. From the site, and unless ?siteOnly=1
 * also from the user's Yoto account. If it was shared, its library entry is hidden for good (it can't be shown again).
 */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const card = await one("select * from cards where id=$1", [(await ctx.params).id]);
  if (!card) return fail("הכרטיס לא נמצא", 404);
  const siteOnly = new URL(req.url).searchParams.get("siteOnly") === "1";
  if (card.yoto_card_id && !siteOnly) {
    try { await deleteCard(card.user_id, card.yoto_card_id); }
    catch (e: any) {
      if (e instanceof YotoAuthError) return fail("החיבור של המשתמש ל-Yoto לא פעיל, אז אי אפשר להסיר שם. אפשר להסיר רק מהאתר.", 409);
      console.error("admin delete card", e);
      return fail("ההסרה ב-Yoto נכשלה. אפשר לנסות שוב או להסיר רק מהאתר.");
    }
  }
  await q("update library set hidden=true, hidden_by=null, links_error=$2 where source_card=$1", [card.id, "הוסר על ידי מנהל"]);
  await q("update items set included=false where job_id=$1 and card_idx=$2", [card.job_id, card.idx]);
  await q("delete from cards where id=$1", [card.id]);
  const left = await one("select count(*)::int as n from cards where job_id=$1", [card.job_id]);
  if (!Number(left?.n)) await q("delete from jobs where id=$1", [card.job_id]);
  await track("admin_card_remove", { userId: u.id, meta: { title: card.title, owner: card.user_id, yoto: !siteOnly && !!card.yoto_card_id } });
  return json({ ok: true });
}
