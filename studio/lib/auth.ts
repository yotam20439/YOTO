import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { q, one, newId } from "./db";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number) => Promise<Buffer>;
const COOKIE = "ys_session";

function secret(): Uint8Array {
  const s = process.env.SESSION_SECRET || process.env.DATABASE_URL || "dev-secret-change-me";
  return new TextEncoder().encode(s);
}
export function internalSecret(): string {
  return Buffer.from(secret()).toString("base64url").slice(0, 32);
}

export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scryptAsync(pw, salt, 64);
  return `${salt.toString("base64")}:${key.toString("base64")}`;
}
async function checkPassword(pw: string, stored: string): Promise<boolean> {
  const [s, k] = stored.split(":");
  const key = await scryptAsync(pw, Buffer.from(s, "base64"), 64);
  const want = Buffer.from(k, "base64");
  return key.length === want.length && timingSafeEqual(key, want);
}

export { weakPassword } from "./pwrules";
import { weakPassword } from "./pwrules";

export type User = { id: string; email: string; name: string; helper_key: string; lang?: string | null };

export async function createUser(email: string, name: string, pw: string): Promise<User> {
  email = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("כתובת המייל לא נראית תקינה");
  const weak = weakPassword(pw);
  if (weak) throw new Error(weak);
  if (await one("select id from users where email=$1", [email])) throw new Error("כבר קיים משתמש עם המייל הזה – אפשר פשוט להתחבר");
  const user: User = { id: newId("u_"), email, name: name.trim() || email.split("@")[0], helper_key: newId("hk_") + newId() };
  await q("insert into users(id,email,name,pass_hash,helper_key) values($1,$2,$3,$4,$5)", [
    user.id, user.email, user.name, await hashPassword(pw), user.helper_key,
  ]);
  return user;
}

export async function verifyLogin(email: string, pw: string): Promise<User> {
  email = email.trim().toLowerCase();
  // guessing passwords: after 8 wrong tries for one email, wait 15 minutes
  const fails = await one("select count(*)::int as n from events where type='login_fail' and path=$1 and ts > now() - interval '15 minutes'", [email]);
  if (Number(fails?.n) >= 8) throw new Error("יותר מדי ניסיונות. אפשר לנסות שוב בעוד רבע שעה");
  const row = await one("select * from users where email=$1", [email]);
  if (!row || !(await checkPassword(pw, row.pass_hash))) {
    await q("insert into events(type,path) values('login_fail',$1)", [email]).catch(() => {});
    throw new Error("המייל או הסיסמה לא נכונים");
  }
  if (row.blocked) throw new Error("החשבון הזה חסום. לפרטים אפשר לכתוב למפעיל האתר.");
  return { id: row.id, email: row.email, name: row.name, helper_key: row.helper_key };
}

export async function startSession(userId: string) {
  const token = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("90d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 90 * 24 * 3600,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const row = await one("select id,email,name,helper_key,lang,pw_changed_at from users where id=$1 and not blocked", [payload.sub]);
    // a sign-in from before the password changed is over (changing the password signs out every other device)
    if (row && stale(payload.iat, row.pw_changed_at)) return null;
    if (row) delete row.pw_changed_at;
    await (await import("./track")).loadRoles();
    return (row as User) || null;
  } catch (e) {
    if ((e as any)?.digest === "DYNAMIC_SERVER_USAGE") throw e;
    console.error("currentUser", e);
    return null;
  }
}

/** The signed-in user's email from a session token (for the proxy, which has no next/headers). */
export async function emailFromSession(token?: string | null): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    const row = await one("select email, pw_changed_at from users where id=$1 and not blocked", [payload.sub]);
    return row && !stale(payload.iat, row.pw_changed_at) ? (row.email as string) : null;
  } catch { return null; }
}
export const SESSION_COOKIE = COOKIE;
/** Whether a sign-in (issued at `iat`, seconds) came before the password's last change (ms). */
function stale(iat: number | undefined, changed: any): boolean {
  return !!changed && (iat || 0) < Math.floor(Number(changed) / 1000);
}

export async function userByHelperKey(key: string | null): Promise<User | null> {
  if (!key) return null;
  return ((await one("select id,email,name,helper_key from users where helper_key=$1", [key])) as User) || null;
}

/* ---------- forgot password: a short pass, given after signing in with the connected Yoto account ---------- */
const RESET = "ys_reset";
export async function startReset(userId: string) {
  const token = await new SignJWT({ sub: userId, purpose: "reset" }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("15m").sign(secret());
  (await cookies()).set(RESET, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 15 * 60 });
}
export async function resetUser(): Promise<{ id: string; name: string; email: string } | null> {
  const t = (await cookies()).get(RESET)?.value;
  if (!t) return null;
  try {
    const { payload } = await jwtVerify(t, secret());
    if (payload.purpose !== "reset") return null;
    return (await one("select id, name, email from users where id=$1", [payload.sub])) as any;
  } catch { return null; }
}
export async function setPassword(userId: string, pw: string) {
  const weak = weakPassword(pw);
  if (weak) throw new Error(weak);
  // the new password ends every sign-in from before it; the caller starts a fresh one on this device
  await q("update users set pass_hash=$2, pw_changed_at=$3 where id=$1", [userId, await hashPassword(pw), Date.now()]);
  const u = await one("select email from users where id=$1", [userId]);
  if (u) await q("delete from events where type='login_fail' and path=$1", [u.email]);
}
export async function endReset() { (await cookies()).delete(RESET); }

/* ---------- a reset link the admin sends by hand, for someone who has no Yoto connected ---------- */
const ph = (h: string | null) => String(h || "").slice(-12);
export async function makeResetLink(userId: string) {
  const u = await one("select pass_hash from users where id=$1", [userId]);
  if (!u) throw new Error("המשתמש לא נמצא");
  // works for 48 hours and only until the password changes (so once)
  return new SignJWT({ sub: userId, purpose: "reset-link", ph: ph(u.pass_hash) }).setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("48h").sign(secret());
}
export async function openResetLink(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.purpose !== "reset-link") return false;
    const u = await one("select pass_hash from users where id=$1 and not blocked", [payload.sub]);
    if (!u || ph(u.pass_hash) !== payload.ph) return false;
    await startReset(String(payload.sub));
    return true;
  } catch { return false; }
}
