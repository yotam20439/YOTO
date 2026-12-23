import { q, one } from "./db";
import { isAdmin } from "./track";
import { radioLive } from "./radio-live";

/**
 * Trying out the kids' radio: the admin invites people one by one. An invited person is asked once, and only after a yes
 * sees the player and the radio page. How much they listen on the site is counted, and they can send feedback.
 */
export type Access = "admin" | "tester" | "invited" | "open" | null;
export const INVITE_TEXT = "היי! אני בונה רדיו לילדים בעברית, עם סיפורים, שירים וצחוקים כל היום. הוא עוד בבדיקה, ואשמח שתהיו מהראשונים לנסות ולספר לי מה דעתכם. רוצים?";
export const PLACES = ["phone", "computer", "yoto"];
const clean = (v: any, n: number) => String(v || "").trim().slice(0, n);

/** What this person may see, and the invitation's text while they haven't answered it. */
export async function radioAccess(u?: { id: string; email: string } | null): Promise<{ access: Access; text?: string }> {
  if (u && isAdmin(u.email)) return { access: "admin" };
  const t = u ? await one("select status, text from radio_testers where user_id=$1", [u.id]).catch(() => null) : null;
  if (t?.status === "yes") return { access: "tester" };
  if (radioLive()) return { access: "open" };
  return t?.status === "invited" ? { access: "invited", text: t.text } : { access: null };
}

/** Yes or no to the invitation; "no" later on is leaving the test. */
export async function answer(userId: string, yes: boolean) {
  const r = await one("update radio_testers set status=$2, answered_at=now() where user_id=$1 and status in ('invited','yes') returning user_id", [userId, yes ? "yes" : "no"]);
  if (!r) throw new Error("ההזמנה כבר לא פעילה");
}
/** A minute of listening on the site (`start`: the radio was just turned on). True, once, when it's time to ask what they think. */
export async function heard(userId: string, start: boolean) {
  const r = await one(`update radio_testers set plays = plays + $2, minutes = minutes + (case when $2 = 0 and (last_at is null or last_at < now() - interval '45 seconds') then 1 else 0 end), last_at = now()
    where user_id=$1 and status='yes' returning plays, minutes, asked`, [userId, start ? 1 : 0]);
  if (!r || r.asked || !(r.minutes >= 20 || (r.plays >= 3 && r.minutes >= 5))) return false;
  if (await one("select 1 from radio_feedback where user_id=$1", [userId])) return false;
  return !!(await one("update radio_testers set asked=true where user_id=$1 and not asked returning user_id", [userId]));
}
export async function feedback(userId: string, name: string, b: any) {
  const rating = [1, 2, 3].includes(Number(b.rating)) ? Number(b.rating) : null;
  const text = clean(b.text, 1000);
  const places = (Array.isArray(b.places) ? b.places : []).filter((p: any) => PLACES.includes(p)).join(",");
  if (!rating && !text) throw new Error("בחרו סמיילי או כתבו כמה מילים");
  const n = await one("select count(*)::int as n from radio_feedback where user_id=$1 and created_at > now() - interval '1 day'", [userId]);
  if (Number(n?.n) >= 20) throw new Error("כבר קיבלנו מכם הרבה פידבק היום, תודה! אפשר להמשיך מחר");
  await q("insert into radio_feedback(user_id, rating, places, text) values($1,$2,$3,$4)", [userId, rating, places, text]);
  await (await import("./push")).notifyAdmins({ title: "💬 פידבק חדש על הרדיו", body: `${name}: ${text || ["", "לא משהו", "בסדר", "מעולה"][rating || 0]}`, url: "/admin/radio/testers" });
}

// ---- admin ----
export async function invite(who: { userId?: string; email?: string }, text: string) {
  const u = who.userId ? await one("select id, name, email, blocked from users where id=$1", [who.userId])
    : await one("select id, name, email, blocked from users where lower(email)=lower($1)", [clean(who.email, 200)]);
  if (!u) throw new Error("לא נמצא משתמש עם המייל הזה");
  if (u.blocked) throw new Error("המשתמש הזה חסום");
  if (isAdmin(u.email)) throw new Error("אדמינים כבר רואים את הרדיו");
  const t = clean(text, 600) || INVITE_TEXT;
  const r = await one(`insert into radio_testers(user_id, text) values($1,$2)
    on conflict (user_id) do update set status='invited', text=$2, invited_at=now(), answered_at=null where radio_testers.status in ('no','out') returning user_id`, [u.id, t]);
  if (!r) throw new Error(`${u.name} כבר ברשימה`);
  await (await import("./push")).notify(u.id, { title: "🎵 רוצים לנסות את הרדיו לילדים?", body: t.slice(0, 160), url: "/radio", tag: "radio-invite" });
  return u.name as string;
}
export async function remove(userId: string) {
  // an invitation nobody answered goes away; someone who took part stays listed, for their feedback
  await q("delete from radio_testers where user_id=$1 and status='invited'", [userId]);
  await q("update radio_testers set status='out' where user_id=$1 and status='yes'", [userId]);
}
export const testerOf = (userId: string) => one("select status, invited_at, minutes from radio_testers where user_id=$1", [userId]);
export async function overview() {
  return {
    text: INVITE_TEXT,
    testers: await q(`select t.user_id, t.status, t.invited_at, t.answered_at, t.last_at, t.plays, t.minutes, u.name, u.email,
        exists(select 1 from push_subs s where s.user_id=t.user_id) as push
      from radio_testers t join users u on u.id=t.user_id order by array_position(array['yes','invited','no','out'], t.status), t.invited_at desc`),
    feedback: await q("select f.id, f.user_id, f.rating, f.places, f.text, f.created_at, u.name from radio_feedback f join users u on u.id=f.user_id order by f.created_at desc limit 200"),
  };
}
