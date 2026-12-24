import { q, one } from "./db";
import { notify } from "./push";
import { track } from "./track";

/** Reported library cards, newest report first, with who reported and why, and how many warnings the owner already got. */
export async function reportQueue() {
  const rows = await q(`select l.id, l.title, l.owner, l.hidden, l.pick, u.name as owner_name, u.email as owner_email, u.blocked as owner_blocked,
      (select count(*)::int from user_msgs m where m.user_id=l.owner and m.kind='warning') as warnings,
      json_agg(json_build_object('name', ru.name, 'id', r.user_id, 'reason', r.reason, 'at', r.created_at) order by r.created_at desc) as reports,
      max(r.created_at) as last_at
    from library_reports r join library l on l.id=r.entry_id left join users u on u.id=l.owner left join users ru on ru.id=r.user_id
    group by l.id, u.name, u.email, u.blocked order by max(r.created_at) desc`);
  return rows.map((r) => ({ ...r, reports: typeof r.reports === "string" ? JSON.parse(r.reports) : r.reports }));
}

/** The admin looked at a reported card: it's fine (back in the library), or it comes out. */
export async function settleReports(adminId: string, entryId: string, action: "ok" | "remove") {
  const e = await one("select id, title, owner from library where id=$1", [entryId]);
  if (!e) throw new Error("הכרטיס לא נמצא");
  await q("delete from library_reports where entry_id=$1", [entryId]);
  await q("update library set hidden=$2 where id=$1", [entryId, action === "remove"]);
  await track(action === "remove" ? "report_remove" : "report_ok", { userId: adminId, meta: { entry: entryId, title: e.title } });
  return e;
}

/** A message from the admin to one user: a push now, and a notice on the site until they tap "got it". */
export async function messageUser(adminId: string, userId: string, text: string, kind: "warning" | "note", entryId?: string) {
  text = text.trim().slice(0, 600);
  if (!text) throw new Error("צריך לכתוב הודעה");
  const u = await one("select id from users where id=$1", [userId]);
  if (!u) throw new Error("המשתמש לא נמצא");
  const e = entryId ? await one("select title from library where id=$1", [entryId]) : null;
  await q("insert into user_msgs(user_id, kind, text, entry_id, entry_title) values($1,$2,$3,$4,$5)", [userId, kind, text, entryId || null, e?.title || null]);
  await notify(userId, { title: kind === "warning" ? "⚠️ הודעה חשובה מ-Myostudio" : "✉️ הודעה מ-Myostudio", body: text.slice(0, 160), url: "/home", tag: "admin-msg" }).catch(() => 0);
  await track(kind === "warning" ? "user_warned" : "user_messaged", { userId: adminId, meta: { user: userId, entry: entryId || undefined } });
}

export async function unreadMessages(userId: string) {
  return q("select id, kind, text, entry_id, entry_title, created_at from user_msgs where user_id=$1 and read_at is null order by created_at", [userId]);
}
