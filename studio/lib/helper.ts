import { userByHelperKey, type User } from "./auth";
import { q } from "./db";

/** The YouTube helper is for the site owner only: it was taken off the site for everyone else (December 2026). */
export async function helperUser(req: Request): Promise<User | null> {
  const u = await userByHelperKey(req.headers.get("x-helper-key"));
  if (!u || !(await import("./track")).isOwner(u.email)) return null;
  if (u) await q("update users set helper_seen=$2 where id=$1", [u.id, Date.now()]);
  return u;
}
