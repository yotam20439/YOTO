import { q, one } from "./db";
import { forget } from "./shelf-store";
import { dropUpload } from "./jobs";

/**
 * Deletes an account and everything kept for it here: cards made on the site, library entries shared from it
 * (and their stored audio), hearts, requests and votes, notifications, visits, the Yoto connection.
 * Cards in the person's own Yoto account stay there, and cards other people already added stay theirs.
 */
export async function deleteAccount(userId: string) {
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
  const { dropRecording } = await import("./invites");
  for (const r of await q("select pathname from invite_recs where user_id=$1 and status='new'", [userId])) await dropRecording(r.pathname);
  await q("delete from push_subs where user_id=$1", [userId]);
  await q("delete from presence where user_id=$1", [userId]);
  const u = await one("select email from users where id=$1", [userId]);
  await q("delete from events where user_id=$1 or (type='login_fail' and path=$2)", [userId, u?.email || ""]);
  await q("delete from users where id=$1", [userId]); // the Yoto connection, jobs and cards go with it
}
