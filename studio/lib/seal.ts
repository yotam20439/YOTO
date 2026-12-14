import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";

/**
 * Secrets kept in the database (the Yoto tokens) are sealed with AES-256-GCM. The key is derived from SESSION_SECRET,
 * which lives only in the server's environment, so a copy of the database alone doesn't give the tokens away.
 */
let key: Buffer | null = null;
const k = () => {
  if (key) return key;
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is missing");
  return (key = scryptSync(s, "yoto-studio/tokens/v1", 32));
};
const PREFIX = "enc:v1:";
export const isSealed = (v: string | null | undefined) => typeof v === "string" && v.startsWith(PREFIX);

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k(), iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}

/** The plain value; values saved before sealing existed pass through as they are. */
export function unseal(v: string | null | undefined): string | null {
  if (v == null) return null;
  if (!isSealed(v)) return v;
  const raw = Buffer.from(v.slice(PREFIX.length), "base64url");
  const d = createDecipheriv("aes-256-gcm", k(), raw.subarray(0, 12));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString("utf8");
}

/**
 * The move to Railway: the new server has its own SESSION_SECRET. While SESSION_SECRET_NEXT (that same value) is set on
 * the current server, every Yoto token is also kept sealed with it (yoto_tokens.access_next / refresh_next), so the
 * new server can read the tokens in a copy of the database and nobody has to connect Yoto again.
 */
let nextKey: Buffer | null | undefined;
const kNext = () => {
  if (nextKey !== undefined) return nextKey;
  const s = process.env.SESSION_SECRET_NEXT;
  return (nextKey = s && s !== process.env.SESSION_SECRET ? scryptSync(s, "yoto-studio/tokens/v1", 32) : null);
};
export const hasNextKey = () => !!kNext();
/** Sealed for the new server, or null when no SESSION_SECRET_NEXT is set. */
export function sealNext(plain: string | null): string | null {
  const key = kNext();
  if (!key || plain == null) return null;
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const body = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return PREFIX + Buffer.concat([iv, c.getAuthTag(), body]).toString("base64url");
}
/** Like unseal, but null instead of an error when the value was sealed with another server's key. */
export function tryUnseal(v: string | null | undefined): string | null {
  try { return unseal(v); } catch { return null; }
}
