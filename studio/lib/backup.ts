import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { gzipSync, gunzipSync } from "zlib";
import { q, one, newId } from "./db";
import { put, drop, readStored } from "./shelf-store";
import { sessionSecret } from "./secret";

/**
 * Our own copy of the database, once a day. Neon's free plan can only rewind 6 hours, so a mistake noticed
 * the next morning would otherwise be lost. Each copy is compressed and encrypted (AES-256-GCM, a key made from
 * SESSION_SECRET), kept in private storage (R2), and the last 3 are kept. Visit logs and "who's online" aren't copied.
 */
const TABLES = ["users", "yoto_tokens", "jobs", "sources", "items", "cards", "icon_png", "library", "library_requests", "request_votes",
  "library_likes", "library_reports", "push_subs", "yoto_icons", "invites", "invite_recs", "originals", "characters", "beds", "series", "kv", "families", "family_members", "family_invites", "posts", "user_msgs", "radio_testers", "radio_feedback"];
const KEEP = 3;
const MAGIC = Buffer.from("YSB1");
const key = () => scryptSync(sessionSecret(), "yoto-studio/backup/v1", 32);

function seal(buf: Buffer) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(buf), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
function unseal(buf: Buffer) {
  if (!buf.subarray(0, 4).equals(MAGIC)) throw new Error("זה לא קובץ גיבוי");
  const d = createDecipheriv("aes-256-gcm", key(), buf.subarray(4, 16));
  d.setAuthTag(buf.subarray(16, 32));
  return Buffer.concat([d.update(buf.subarray(32)), d.final()]);
}

export async function makeBackup() {
  const data: Record<string, any[]> = {};
  const rows: Record<string, number> = {};
  for (const t of TABLES) {
    data[t] = await q(`select * from ${t}`).catch(() => []);
    rows[t] = data[t].length;
  }
  const raw = Buffer.from(JSON.stringify({ v: 1, at: new Date().toISOString(), tables: data }));
  const file = seal(gzipSync(raw, { level: 9 }));
  const pathname = await put(`backups/db-${new Date().toISOString().slice(0, 10)}.ysb`, file, "application/octet-stream");
  const id = newId("b_");
  await q("insert into backups(id, pathname, bytes, rows) values($1,$2,$3,$4)", [id, pathname, file.length, JSON.stringify(rows)]);
  for (const old of await q("select id, pathname from backups order by created_at desc offset $1", [KEEP])) {
    await drop([old.pathname]);
    await q("delete from backups where id=$1", [old.id]);
  }
  return { id, bytes: file.length, raw: raw.length, rows };
}

/** Opens the newest copy the way a restore would (decrypt, unzip, read every table) and compares it with the live database. */
export async function checkBackup() {
  const b = await one("select * from backups order by created_at desc limit 1");
  if (!b) return { ok: false, note: "עוד אין גיבוי" };
  let ok = true;
  const notes: string[] = [];
  try {
    const parsed = JSON.parse(gunzipSync(unseal(await readStored(b.pathname))).toString("utf8"));
    for (const t of TABLES) {
      const n = Array.isArray(parsed.tables?.[t]) ? parsed.tables[t].length : -1;
      if (n < 0) { ok = false; notes.push(`${t} חסרה`); continue; }
      const live = Number((await one(`select count(*)::int as n from ${t}`).catch(() => null))?.n ?? 0);
      // the live database keeps changing; a copy holding far fewer rows than the site has now would be a problem
      if (live > 20 && n < live * 0.5) { ok = false; notes.push(`${t}: ${n} בגיבוי, ${live} עכשיו`); }
    }
    const users = parsed.tables.users?.length ?? 0, cards = parsed.tables.cards?.length ?? 0, lib = parsed.tables.library?.length ?? 0;
    notes.unshift(`נפתח ונקרא בהצלחה: ${users} משתמשים, ${cards} כרטיסים, ${lib} כרטיסים בספרייה`);
  } catch (e: any) {
    ok = false;
    notes.push(`לא הצלחתי לפתוח את הגיבוי: ${String(e?.message || e).slice(0, 120)}`);
  }
  const note = notes.join(" · ").slice(0, 500);
  await q("update backups set checked_at=now(), check_ok=$2, check_note=$3 where id=$1", [b.id, ok, note]);
  return { ok, note };
}

export async function backupStatus() {
  const list = await q("select id, bytes, rows, created_at, checked_at, check_ok, check_note from backups order by created_at desc limit $1", [KEEP]);
  return list.map((b) => ({ ...b, bytes: Number(b.bytes), rows: typeof b.rows === "string" ? JSON.parse(b.rows) : b.rows }));
}

/** Daily: a new copy, and every Sunday a full check of it. A failure goes to the admin's phone. */
export async function dailyBackup() {
  const { notifyAdmins } = await import("./push");
  try {
    await makeBackup();
    if (new Date().getUTCDay() === 0) {
      const c = await checkBackup();
      if (!c.ok) await notifyAdmins({ title: "💾 בדיקת הגיבוי נכשלה", body: c.note.slice(0, 180), url: "/admin", tag: "backup" });
    }
  } catch (e: any) {
    console.error("backup", e);
    await notifyAdmins({ title: "💾 הגיבוי היומי נכשל", body: String(e?.message || e).slice(0, 180), url: "/admin", tag: "backup" });
  }
}
