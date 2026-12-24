import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { q, one } from "@/lib/db";
import { cleanPhoto, cleanTheme } from "@/lib/jobs";
import { publishCard } from "@/lib/publish";
import { YotoAuthError, deleteCard, isOtherAccount } from "@/lib/yoto";
import { track } from "@/lib/track";
import { shareInfo } from "@/lib/library";
import { followableSources } from "@/lib/follow";
import { isImported } from "@/lib/yoto-import";
import { FromYotoLocked } from "@/lib/publish";

export const maxDuration = 60;

async function load(userId: string, id: string) {
  const card = await one("select * from cards where id=$1 and user_id=$2", [id, userId]);
  if (!card) return null;
  const tracks = await q("select id, title, icon, duration, included, sha, info from items where job_id=$1 and card_idx=$2 and status='ready' order by included desc, pos", [card.job_id, card.idx]);
  return { card, tracks };
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const d = await load(u.id, (await ctx.params).id);
  if (!d) return fail("הכרטיס לא נמצא", 404);
  const { card, tracks } = d;
  const share = await shareInfo(u.id, card.id).catch(() => null);
  const fromYoto = await isImported(card.id);
  return json({ fromYoto,
    follow: { on: !!card.follow, can: !fromYoto && card.status === "done" && (await followableSources(card.id)).length > 0, added: Number(card.follow_added || 0), checked: Number(card.follow_checked || 0) },
    share: share && !share.mix ? { shareable: share.shareable, privateCount: share.privateCount, youtubeCount: share.youtubeCount, shared: share.shared, pending: share.pending, rejected: share.rejected } : null,
    id: card.id, title: card.title, theme: card.theme, hasPhoto: !!card.photo, exactCover: !!(card.exact_cover && card.photo), status: card.status, updated: Number(card.updated_at || 0),
    tracks: tracks.map((t) => ({ id: t.id, title: t.title, icon: t.icon, duration: t.duration, included: t.included })),
  });
}

/** Saves edits and updates the same card on Yoto (no audio is uploaded again). */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const d = await load(u.id, (await ctx.params).id);
  if (!d) return fail("הכרטיס לא נמצא", 404);
  const { card, tracks } = d;
  if (card.status !== "done") return fail("אפשר לערוך רק כרטיס שכבר נוצר");
  if (await isImported(card.id)) return fail(new FromYotoLocked().message, 403);
  const wrong = await (await import("@/lib/family")).wrongYoto(u.id, card);
  if (wrong) return fail(wrong, 409);
  const b = await req.json().catch(() => ({}));
  const byId = new Map(tracks.map((t) => [t.id, t]));
  const list = (Array.isArray(b.tracks) ? b.tracks : []).filter((t: any) => byId.has(t.id));
  if (!list.length) return fail("צריך להשאיר לפחות רצועה אחת");
  if (list.length > 100) return fail("עד 100 רצועות בכרטיס");
  const title = String(b.title || card.title).trim().slice(0, 80) || card.title;
  const theme = b.theme === undefined ? card.theme : cleanTheme(b.theme);
  const photo = b.photo === undefined ? card.photo : b.photo === null ? null : cleanPhoto(b.photo) ?? card.photo;
  // a cover kept exactly as it was (from Yoto or the library) stays so until a new photo or a background is chosen
  const exact = !!card.exact_cover && b.photo === undefined && !!photo;
  await q("update cards set title=$2, theme=$3, photo=$4, exact_cover=$5 where id=$1", [card.id, title, theme, photo, exact]);
  await q("update items set included=false where job_id=$1 and card_idx=$2", [card.job_id, card.idx]);
  const items = [];
  for (const [i, t] of list.entries()) {
    const row = byId.get(t.id)!;
    const icon = typeof t.icon === "string" && /^(y:[\w-]{4,80}|[a-z0-9]{2,20})$/.test(t.icon) ? t.icon : row.icon;
    const tTitle = String(t.title || row.title).trim().slice(0, 120) || row.title;
    await q("update items set included=true, pos=$2, title=$3, icon=$4 where id=$1", [t.id, i + 1, tTitle, icon]);
    items.push({ id: t.id, title: tTitle, sha: row.sha, info: row.info, icon });
  }
  try {
    await publishCard(u.id, { ...card, title, theme, photo, exact_cover: exact }, items);
  } catch (e: any) {
    if (e instanceof YotoAuthError) return fail("החיבור ל-Yoto פג. התחברו מחדש בדף הבית ונסו שוב.", 409);
    if (e instanceof FromYotoLocked) return fail(e.message, 403);
    if (isOtherAccount(e)) return fail("Yoto לא מאפשר לשנות את הכרטיס הזה. כנראה הוא נוצר בחשבון Yoto אחר מזה שמחובר עכשיו לאתר. אפשר לחבר מחדש את החשבון ההוא ב״החשבון שלי״, או למחוק את הכרטיס מהאתר בלבד וליצור אותו מחדש.", 409);
    console.error("edit card", e);
    return fail("העדכון ב-Yoto נכשל, נסו שוב בעוד רגע");
  }
  await track("card_edit", { userId: u.id, meta: { title, tracks: items.length } });
  return json({ ok: true });
}

/** Deletes the card from the site and (unless ?keepYoto=1) from the user's Yoto library. */
export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const card = await one("select * from cards where id=$1 and user_id=$2", [(await ctx.params).id, u.id]);
  if (!card) return fail("הכרטיס לא נמצא", 404);
  const keepYoto0 = new URL(req.url).searchParams.get("keepYoto") === "1";
  const wrong = keepYoto0 ? null : await (await import("@/lib/family")).wrongYoto(u.id, card);
  if (wrong) return fail(wrong, 409);
  // a card from the person's own Yoto only leaves the site: the card in Yoto isn't touched
  const keepYoto = new URL(req.url).searchParams.get("keepYoto") === "1" || await isImported(card.id);
  if (card.yoto_card_id && !keepYoto) {
    try { await deleteCard(u.id, card.yoto_card_id); }
    catch (e: any) {
      if (e instanceof YotoAuthError) return fail("החיבור ל-Yoto פג. התחברו מחדש בדף הבית ונסו שוב.", 409);
      if (isOtherAccount(e)) return fail("Yoto לא מאפשר למחוק את הכרטיס הזה. כנראה הוא נוצר בחשבון Yoto אחר מזה שמחובר עכשיו לאתר. כדי למחוק אותו מהאתר בלבד, לחצו שוב על מחיקה והסירו את הסימון מ״למחוק גם מספריית ה-Yoto״.", 409);
      console.error("delete card", e);
      return fail("המחיקה ב-Yoto נכשלה, נסו שוב בעוד רגע");
    }
  }
  await q("update items set included=false where job_id=$1 and card_idx=$2", [card.job_id, card.idx]);
  await q("delete from cards where id=$1", [card.id]);
  const left = await one("select count(*)::int as n from cards where job_id=$1", [card.job_id]);
  if (!Number(left?.n)) await q("delete from jobs where id=$1 and user_id=$2", [card.job_id, u.id]);
  await track("card_delete", { userId: u.id, meta: { title: card.title, yoto: !keepYoto } });
  return json({ ok: true });
}
