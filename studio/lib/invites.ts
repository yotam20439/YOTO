import { promises as fs } from "fs";
import path from "path";
import { q, one, newId } from "./db";

/**
 * Recording invitations: a parent sends a link to grandma, she records a story from her phone with no account,
 * and the recording waits for the parent, who adds it to a card. A link works for 14 days and up to 20 recordings.
 * Recordings nobody used are deleted after 30 days.
 */
export const INVITE_DAYS = 14;
export const MAX_RECS = 20;

export async function createInvite(userId: string, note = "") {
  const id = newId("v_");
  await q("insert into invites(id,user_id,note,expires_at) values($1,$2,$3, now() + make_interval(days => $4))", [id, userId, note.trim().slice(0, 200), INVITE_DAYS]);
  return id;
}

/** A link that still works, with the first name of the parent who sent it. */
export async function liveInvite(token: string) {
  if (!/^v_[\w-]{10,40}$/.test(token)) return null;
  return one(`select i.id, i.user_id, i.note, i.uses, i.expires_at, u.name from invites i join users u on u.id=i.user_id
              where i.id=$1 and i.expires_at > now() and i.uses < $2 and not u.blocked`, [token, MAX_RECS]);
}

export async function addRecording(token: string, pathname: string, title: string, from: string, bytes: number) {
  const inv = await liveInvite(token);
  if (!inv) throw new Error("הקישור הזה כבר לא פעיל. בקשו קישור חדש ממי ששלח אותו.");
  if (!pathname.startsWith(`inv/${token}/`)) throw new Error("נתיב לא מורשה");
  const up = await one("update invites set uses=uses+1 where id=$1 and uses < $2 returning uses", [token, MAX_RECS]);
  if (!up) throw new Error("לקישור הזה כבר נשלחו הרבה הקלטות. בקשו קישור חדש.");
  const id = newId("r_");
  const name = from.trim().slice(0, 40);
  await q("insert into invite_recs(id,invite_id,user_id,title,from_name,pathname,bytes) values($1,$2,$3,$4,$5,$6,$7)",
    [id, token, inv.user_id, title.trim().slice(0, 80) || "הקלטה", name, pathname, Math.max(0, Math.round(bytes) || 0)]);
  const { notify } = await import("./push");
  await notify(inv.user_id, { title: `🎙️ ${name || "מישהו"} שלח/ה לכם הקלטה`, body: `"${title.trim().slice(0, 60) || "הקלטה"}" מחכה לכם. אפשר להוסיף אותה לכרטיס חדש.`, url: "/new", tag: `rec-${id}` });
  return id;
}

export async function myRecordings(userId: string) {
  return q("select id, title, from_name, bytes, created_at, pathname from invite_recs where user_id=$1 and status='new' order by created_at desc limit 50", [userId]);
}
export async function myInvites(userId: string) {
  return q("select id, note, uses, expires_at, created_at from invites where user_id=$1 and expires_at > now() order by created_at desc limit 10", [userId]);
}

/* ---- the audio itself: private Vercel Blob, or a folder for local tests ---- */
const localDir = () => process.env.LOCAL_BLOB_DIR || "";
export const directUpload = () => !process.env.BLOB_READ_WRITE_TOKEN && !!localDir();
const localPath = (p: string) => path.join(localDir(), p.replace(/[^\w.-]/g, "_"));

export async function saveLocal(pathname: string, buf: Buffer) {
  await fs.mkdir(localDir(), { recursive: true });
  await fs.writeFile(localPath(pathname), buf);
}
export async function readRecording(pathname: string): Promise<Buffer> {
  if (directUpload()) return fs.readFile(localPath(pathname));
  const { get } = await import("@vercel/blob");
  const f = await get(pathname, { access: "private" });
  if (!f?.stream) throw new Error("ההקלטה לא נמצאה");
  return Buffer.from(await new Response(f.stream).arrayBuffer());
}
export async function dropRecording(pathname: string) {
  try {
    if (directUpload()) await fs.unlink(localPath(pathname));
    else { const { del } = await import("@vercel/blob"); await del(pathname); }
  } catch (e) { console.error("drop recording", e); }
}

/** Daily: unused recordings after 30 days, and old links. */
export async function cleanupInvites() {
  for (const r of await q("delete from invite_recs where status='new' and created_at < now() - interval '30 days' returning pathname")) await dropRecording(r.pathname);
  await q("delete from invite_recs where status<>'new' and created_at < now() - interval '30 days'");
  await q("delete from invites where expires_at < now() - interval '30 days'");
}
