import { userByHelperKey, type User } from "./auth";
import { q } from "./db";

export async function helperUser(req: Request): Promise<User | null> {
  const u = await userByHelperKey(req.headers.get("x-helper-key"));
  if (u) await q("update users set helper_seen=$2 where id=$1", [u.id, Date.now()]);
  return u;
}
