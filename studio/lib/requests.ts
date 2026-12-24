import { q, one, newId } from "./db";
import { notify, notifyAdmins } from "./push";

/** "Missing a card of…": friends ask, others vote "me too", and whoever has it links a library card. */
export async function listRequests(userId: string) {
  const rows = await q(`select r.id, r.text, r.votes, r.done_entry, r.done_private, r.created_at, r.user_id, u.name, l.title as done_title,
      exists(select 1 from request_votes v where v.request_id=r.id and v.user_id=$1) as voted
    from library_requests r left join users u on u.id=r.user_id left join library l on l.id=r.done_entry
    order by (r.done_entry is not null or r.done_private), r.votes desc, r.created_at desc limit 100`, [userId]);
  return rows.map((r) => ({ id: r.id, text: r.text, votes: Number(r.votes || 0), voted: !!r.voted, mine: r.user_id === userId, by: String(r.name || "").split(" ")[0],
    done: r.done_entry ? { id: r.done_entry, title: r.done_title || "כרטיס בספרייה" } : null, sentPrivately: !r.done_entry && !!r.done_private, at: new Date(r.created_at).getTime() }));
}

export async function addRequest(userId: string, text: string) {
  const t = text.replace(/\s+/g, " ").trim().slice(0, 140);
  if (t.length < 3) throw new Error("כתבו מה חסר לכם, למשל: סיפורים של לאה גולדברג");
  if (Number((await one("select count(*)::int as n from library_requests where user_id=$1 and created_at > now() - interval '1 day'", [userId]))?.n) >= 10) throw new Error("אפשר עד 10 בקשות ביום");
  const id = newId("r_");
  await q("insert into library_requests(id, user_id, text, votes) values($1,$2,$3,1)", [id, userId, t]);
  await q("insert into request_votes(request_id, user_id) values($1,$2) on conflict do nothing", [id, userId]);
  const u = await one("select name from users where id=$1", [userId]);
  await notifyAdmins({ title: "📝 בקשה חדשה בספרייה", body: `${u?.name || "מישהו"}: ${t}`, url: "/library#requests", tag: `req-${id}` });
  return id;
}

export async function vote(userId: string, id: string, on: boolean) {
  if (on) await q("insert into request_votes(request_id, user_id) values($1,$2) on conflict do nothing", [id, userId]);
  else await q("delete from request_votes where request_id=$1 and user_id=$2", [id, userId]);
  return Number((await one("update library_requests set votes=(select count(*) from request_votes where request_id=$1) where id=$1 returning votes", [id]))?.votes || 0);
}

/** Someone linked a library card to a request: everyone who asked for it hears about it. */
export async function fulfil(userId: string, id: string, entryId: string) {
  const e = await one("select id, title from library where id=$1 and not hidden", [entryId]);
  if (!e) throw new Error("הכרטיס הזה לא בספרייה");
  const r = await one("update library_requests set done_entry=$2, done_by=$3, done_at=now() where id=$1 and done_entry is null returning text", [id, entryId, userId]);
  if (!r) throw new Error("הבקשה כבר מולאה");
  const by = await one("select name from users where id=$1", [userId]);
  for (const v of await q("select user_id from request_votes where request_id=$1 and user_id<>$2", [id, userId]))
    await notify(v.user_id, { title: "🎉 מצאו לך כרטיס!", body: `${by?.name || "מישהו"} מילא/ה את הבקשה "${r.text}": ${e.title}`, url: `/c/${e.id}`, tag: `req-${id}` });
}

export async function removeRequest(userId: string, id: string, admin: boolean) {
  const r = await one("select user_id from library_requests where id=$1", [id]);
  if (!r || (r.user_id !== userId && !admin)) return false;
  await q("delete from request_votes where request_id=$1", [id]);
  await q("delete from library_requests where id=$1", [id]);
  return true;
}
