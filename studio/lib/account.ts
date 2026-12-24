import { q, one } from "./db";
import { forget } from "./shelf-store";
import { dropUpload } from "./jobs";

/**
 * Deletes an account and everything kept for it here: cards made on the site, library entries shared from it
 * (and their stored audio), hearts, requests and votes, notifications, visits, the Yoto connection.
 * Also: stories made for their child (script and audio), sessions, poll votes, one-time marks, and the admin's notes about them.
 * Cards in the person's own Yoto account stay there, and cards other people already added stay theirs.
 */
export async function deleteAccount(userId: string) {
  // the family account first: a member's family cards stay with the owner; an owner closes the family
  await (await import("./family")).leaveFamily(userId).catch((e) => console.error("delete: family", e));
  const u = await one("select name, email from users where id=$1", [userId]);
  await forgetNotes(userId, u?.name || "", u?.email || ""); // while the cards and requests they point to are still here
  await q("delete from family_invites where created_by=$1", [userId]);
  await q("delete from user_msgs where user_id=$1", [userId]);
  await q("delete from card_gifts where to_user=$1 or from_user=$1", [userId]).catch(() => {});
  await q("delete from feed_dismiss where user_id=$1", [userId]);
  await q("delete from radio_feedback where user_id=$1", [userId]);
  await q("delete from radio_testers where user_id=$1", [userId]);
  await q("delete from email_log where user_id=$1", [userId]);
  await q("delete from library_reports where user_id=$1", [userId]);
  for (const e of await q("select id from library where owner=$1", [userId])) {
    await forget(e.id).catch(() => {});
  }
  await q("delete from library_likes where entry_id in (select id from library where owner=$1)", [userId]);
  await q("delete from library where owner=$1", [userId]);
  for (const r of await q("select url from items where url like 'blob:%' and job_id in (select id from jobs where user_id=$1)", [userId])) dropUpload(r.url);
  await q("update library set likes=greatest(0, likes-1) where id in (select entry_id from library_likes where user_id=$1)", [userId]);
  await q("delete from library_likes where user_id=$1", [userId]);
  await q("update library_requests set votes=greatest(0, votes-1) where id in (select request_id from request_votes where user_id=$1)", [userId]);
  await q("delete from request_votes where user_id=$1", [userId]);
  await q("delete from request_votes where request_id in (select id from library_requests where user_id=$1)", [userId]);
  await q("delete from library_requests where user_id=$1", [userId]);
  await forgetPersonal(userId);
  const { dropRecording } = await import("./invites");
  for (const r of await q("select pathname from invite_recs where user_id=$1 and status='new'", [userId])) await dropRecording(r.pathname);
  await q("delete from push_subs where user_id=$1", [userId]);
  await q("delete from poll_votes where user_id=$1", [userId]);
  await q("delete from kv where k = any($1::text[])", [MARKS.map((m) => m + userId)]);
  // a post meant for hand-picked people: this person leaves the list ("-none-" keeps an emptied list from meaning everyone)
  await q(`update posts set audience = jsonb_set(audience, '{users}', case when jsonb_array_length((audience->'users') - $1::text) > 0 then (audience->'users') - $1::text else '["-none-"]'::jsonb end)
    where jsonb_typeof(audience->'users')='array' and audience->'users' @> to_jsonb($1::text)`, [userId]);
  // visits: by account, and from browsers only this person used (also before signing in)
  const visitors = (await q(`select distinct visitor from events e where user_id=$1 and visitor is not null
    and not exists (select 1 from events x where x.visitor=e.visitor and x.user_id is not null and x.user_id<>$1)`, [userId])).map((r) => r.visitor);
  await q("delete from sessions where user_id=$1 or visitor = $2 or (user_id is null and visitor = any($3::text[]))", [userId, "u:" + userId, visitors]);
  await q("delete from events where user_id is null and visitor = any($1::text[])", [visitors]);
  await q("delete from presence where user_id=$1 or (user_id is null and visitor = any($2::text[]))", [userId, visitors]);
  await q("delete from events where user_id=$1 or (type='login_fail' and path=$2)", [userId, u?.email || ""]);
  await q("delete from users where id=$1", [userId]); // the Yoto connection, jobs and cards go with it
}

/** One-time marks kept per user in kv (key = mark + user id). */
const MARKS = ["psoon_", "sask_", "ownask_", "resetreq_", "yimp_", "yimpn_", "famexp_"];

/** The stories made for this family's child: script and audio go too, unless the same production is used elsewhere. */
async function forgetPersonal(userId: string) {
  const made = await q(`select distinct p.original_id as id from personal_requests p join originals o on o.id=p.original_id
    where p.user_id=$1 and o.series_id is null and o.entry_id is null
      and not exists (select 1 from personal_requests x where x.original_id=p.original_id and x.user_id<>$1)`, [userId]);
  if (made.length) {
    const { deleteOriginal } = await import("./originals");
    for (const o of made) await deleteOriginal(o.id);
  }
  // a story still being written isn't tied to the request yet: the admin is asked to delete the draft
  if (await one("select 1 from personal_requests where user_id=$1 and status='making'", [userId]))
    await (await import("./push")).notifyAdmins({ title: "🗑️ נמחק חשבון עם כרטיס אישי בהכנה", body: "אם כבר התחלת הפקה בשבילו, צריך למחוק אותה בסטודיו.", url: "/admin/studio" }).catch(() => {});
}

/** Notes in the admin's list that name this person, their child, or a card they shared. */
async function forgetNotes(userId: string, name: string, email: string) {
  await q(`delete from admin_notes n where n.url = '/admin/users/' || $1
    or ($2 <> '' and position(lower($2) in lower(coalesce(n.body,''))) > 0)
    or exists (select 1 from library l where l.owner=$1 and n.url = '/library#' || l.id)
    or exists (select 1 from library_requests r where r.user_id=$1 and n.url='/library#requests' and n.body = left($3 || ': ' || r.text, length(n.body)))
    or exists (select 1 from personal_requests p where p.user_id=$1 and p.child_name <> '' and n.url='/admin#growth' and starts_with(n.body, 'סיפור ל' || p.child_name))`, [userId, email, name]);
}
