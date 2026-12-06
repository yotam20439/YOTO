import { q, one } from "./db";
import { randomBytes } from "crypto";

/**
 * A family account, like Yoto's: the owner connects their Yoto once and invites family members.
 * Members make cards here as usual, and the cards go up to the owner's Yoto account. Everyone sees the family's cards.
 */
export const MAX_MEMBERS = 6;
const INVITE_DAYS = 14;

export type Family = { id: string; ownerId: string; ownerName: string; me: "owner" | "member"; members: { id: string; name: string; email: string; role: string; joined_at: string }[] };

export async function familyOf(userId: string): Promise<Family | null> {
  const m = await one("select family_id, role from family_members where user_id=$1", [userId]);
  if (!m) return null;
  const f = await one("select f.id, f.owner_id, u.name as owner_name from families f join users u on u.id=f.owner_id where f.id=$1", [m.family_id]);
  if (!f) return null;
  const members = await q("select u.id, u.name, u.email, fm.role, fm.joined_at from family_members fm join users u on u.id=fm.user_id where fm.family_id=$1 order by fm.role desc, fm.joined_at", [f.id]);
  if (members.length < 2) return null; // a family of one is just an account
  return { id: f.id, ownerId: f.owner_id, ownerName: f.owner_name, me: m.role === "owner" ? "owner" : "member", members: members as any };
}

/** Whose Yoto account this user's cards go to: the family owner's for a member, otherwise their own. */
export async function yotoUserOf(userId: string): Promise<string> {
  const r = await one(`select f.owner_id from family_members fm join families f on f.id=fm.family_id
    where fm.user_id=$1 and fm.role='member' and (select count(*) from family_members x where x.family_id=f.id) > 1`, [userId]);
  return r?.owner_id || userId;
}

/** Everyone in the user's family (the user alone when there is none). */
export async function familyIds(userId: string): Promise<string[]> {
  const r = await q("select fm2.user_id from family_members fm join family_members fm2 on fm2.family_id=fm.family_id where fm.user_id=$1", [userId]);
  return r.length > 1 ? r.map((x) => x.user_id as string) : [userId];
}

/** The owner's invite link (a family is opened with the first invite). */
export async function createInvite(userId: string): Promise<string> {
  const m = await one("select family_id, role from family_members where user_id=$1", [userId]);
  // a member can invite too: the new person joins the same family (the owner's Yoto)
  let fid = m?.family_id;
  if (!fid) {
    fid = "f_" + randomBytes(9).toString("base64url");
    await q("insert into families(id, owner_id) values($1,$2)", [fid, userId]);
    await q("insert into family_members(family_id, user_id, role) values($1,$2,'owner')", [fid, userId]);
  }
  const n = Number((await one("select count(*)::int as n from family_members where family_id=$1", [fid]))?.n || 0);
  if (n >= MAX_MEMBERS) throw new Error(`בחשבון משפחתי יכולים להיות עד ${MAX_MEMBERS} אנשים`);
  // one open invite at a time: the same link until someone uses it
  const open = await one(`select token from family_invites where family_id=$1 and used_by is null and created_at > now() - interval '${INVITE_DAYS} days' order by created_at desc limit 1`, [fid]);
  if (open) return open.token;
  const token = randomBytes(12).toString("base64url");
  await q("insert into family_invites(token, family_id, created_by) values($1,$2,$3)", [token, fid, userId]);
  return token;
}

export async function inviteInfo(token: string) {
  return one(`select i.token, i.family_id, i.used_by, (i.created_at < now() - interval '${INVITE_DAYS} days') as expired, u.name as owner_name, f.owner_id
    from family_invites i join families f on f.id=i.family_id join users u on u.id=f.owner_id where i.token=$1`, [token]);
}

export async function joinFamily(userId: string, token: string) {
  const i = await inviteInfo(token);
  if (!i || i.expired) throw new Error("ההזמנה כבר לא בתוקף. בקשו קישור חדש");
  if (i.used_by && i.used_by !== userId) throw new Error("הקישור הזה כבר שימש מישהו אחר. בקשו קישור חדש");
  if (i.owner_id === userId) throw new Error("זה החשבון המשפחתי שלך");
  const cur = await one("select family_id, role from family_members where user_id=$1", [userId]);
  if (cur?.family_id === i.family_id) return i;
  if (cur?.role === "owner" && Number((await one("select count(*)::int as n from family_members where family_id=$1", [cur.family_id]))?.n) > 1)
    throw new Error("כבר פתחת חשבון משפחתי עם אחרים. כדי להצטרף לחשבון אחר צריך קודם להוציא מהחשבון שלך את בני המשפחה");
  const n = Number((await one("select count(*)::int as n from family_members where family_id=$1", [i.family_id]))?.n || 0);
  if (n >= MAX_MEMBERS) throw new Error(`בחשבון הזה כבר ${MAX_MEMBERS} אנשים`);
  if (cur) await leaveFamily(userId);
  await q("insert into family_members(family_id, user_id, role) values($1,$2,'member')", [i.family_id, userId]);
  await q("update family_invites set used_by=$2, used_at=now() where token=$1", [token, userId]);
  return i;
}

/** Cards a member made in the family live in the owner's Yoto: when the member goes, they stay with the owner (and stay editable). */
async function handOver(memberId: string, familyId: string) {
  const f = await one("select owner_id from families where id=$1", [familyId]);
  if (!f || f.owner_id === memberId) return;
  await q("update jobs set user_id=$2 where id in (select job_id from cards where user_id=$1 and yoto_user=$2)", [memberId, f.owner_id]);
  await q("update cards set user_id=$2 where user_id=$1 and yoto_user=$2", [memberId, f.owner_id]);
}

export async function leaveFamily(userId: string) {
  const m = await one("select family_id, role from family_members where user_id=$1", [userId]);
  if (!m) return;
  if (m.role === "owner") {
    // the owner closes the family: everyone goes back to their own account; the cards they made here stay with the owner
    for (const x of await q("select user_id from family_members where family_id=$1 and role='member'", [m.family_id])) await handOver(x.user_id, m.family_id);
    await q("delete from family_members where family_id=$1", [m.family_id]);
    await q("delete from family_invites where family_id=$1", [m.family_id]);
    await q("delete from families where id=$1", [m.family_id]);
  } else { await handOver(userId, m.family_id); await q("delete from family_members where user_id=$1", [userId]); }
}

export async function removeMember(ownerId: string, memberId: string) {
  const f = await one("select id from families where owner_id=$1", [ownerId]);
  if (!f) throw new Error("אין חשבון משפחתי");
  await handOver(memberId, f.id);
  await q("delete from family_members where family_id=$1 and user_id=$2 and role='member'", [f.id, memberId]);
}

/** A card can be changed on Yoto only through the account it lives in. Null when this user's account is the right one. */
export async function wrongYoto(userId: string, card: any) {
  const lives = card.yoto_user || card.user_id;
  if (lives === (await yotoUserOf(userId))) return null;
  return "הכרטיס הזה נוצר לפני שהצטרפת לחשבון המשפחתי, והוא נמצא בחשבון ה-Yoto שלך. כדי לערוך אותו צריך לצאת מהחשבון המשפחתי.";
}
