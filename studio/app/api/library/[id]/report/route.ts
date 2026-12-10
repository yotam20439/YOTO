import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { q, one } from "@/lib/db";
import { isLibrarian, track } from "@/lib/track";
import { overLimit } from "@/lib/limits";
import { notifyAdmins } from "@/lib/push";

const HIDE_AT = 3; // reports from different people that hide a card until the admin looks

/** Report a library card (not for kids, someone's rights, doesn't work...). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const limit = await overLimit(u, "library_report");
  if (limit) return fail(limit, 429);
  const { id } = await ctx.params;
  const e = await one("select id, title, owner, pick from library where id=$1 and not hidden", [id]);
  if (!e) return fail("לא נמצא", 404);
  if (e.owner === u.id) return fail("אי אפשר לדווח על כרטיס ששיתפתם. אפשר להסתיר אותו מהספרייה.");
  const reason = String((await req.json().catch(() => ({}))).reason || "").slice(0, 300);
  await q("insert into library_reports(entry_id,user_id,reason) values($1,$2,$3) on conflict (entry_id,user_id) do update set reason=$3, created_at=now()", [id, u.id, reason]);
  await track("library_report", { userId: u.id, meta: { entry: id, title: e.title } });
  const n = Number((await one("select count(*)::int as n from library_reports where entry_id=$1", [id]))?.n || 0);
  let hidden = false;
  if (n >= HIDE_AT && !e.pick) { await q("update library set hidden=true, hidden_by=null where id=$1", [id]); hidden = true; }
  await notifyAdmins({ title: hidden ? "🚩 כרטיס הוסתר אחרי דיווחים" : "🚩 דיווח על כרטיס בספרייה", body: `"${e.title}": ${reason || "בלי פירוט"} (${n} דיווחים)`, url: "/admin#review" }).catch(() => {});
  return json({ ok: true });
}

/** Admin: the reports were checked; clear them and show the card again. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isLibrarian(u.email)) return fail("אין הרשאה", 403);
  const { id } = await ctx.params;
  await q("delete from library_reports where entry_id=$1", [id]);
  await q("update library set hidden=false where id=$1", [id]);
  return json({ ok: true });
}
