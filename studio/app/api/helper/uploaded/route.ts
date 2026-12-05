import { helperUser } from "@/lib/helper";
import { json, fail, originOf } from "@/lib/http";
import { q, one } from "@/lib/db";
import { kick } from "@/lib/kick";

export async function POST(req: Request) {
  const u = await helperUser(req);
  if (!u) return fail("bad key", 401);
  const { itemId, bytes } = await req.json().catch(() => ({}));
  if (!itemId) return fail("empty request", 400);
  const it = await one("select i.* from items i join jobs j on j.id=i.job_id where i.id=$1 and j.user_id=$2", [itemId, u.id]);
  if (!it) return fail("not found", 404);
  await q("update items set status='transcoding', bytes=$2, updated_at=$3 where id=$1", [it.id, Number(bytes) || it.bytes || 0, Date.now()]);
  kick(originOf(req), it.job_id);
  return json({ ok: true });
}
