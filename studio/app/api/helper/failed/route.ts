import { helperUser } from "@/lib/helper";
import { json, fail, originOf } from "@/lib/http";
import { q, one } from "@/lib/db";
import { kick } from "@/lib/kick";

export async function POST(req: Request) {
  const u = await helperUser(req);
  if (!u) return fail("bad key", 401);
  const { itemId, sourceId, error } = await req.json().catch(() => ({}));
  const msg = String(error || "ההורדה נכשלה").slice(0, 300);
  if (itemId) {
    const it = await one("select i.* from items i join jobs j on j.id=i.job_id where i.id=$1 and j.user_id=$2", [itemId, u.id]);
    if (it) {
      await q("update items set status=case when attempts>=2 then 'error' else 'waiting_helper' end, attempts=attempts+1, error=$2 where id=$1", [it.id, msg]);
      kick(originOf(req), it.job_id);
    }
  }
  if (sourceId) {
    const s = await one("select s.* from sources s join jobs j on j.id=s.job_id where s.id=$1 and j.user_id=$2", [sourceId, u.id]);
    if (s) { await q("update sources set status='error', error=$2 where id=$1", [s.id, msg]); kick(originOf(req), s.job_id); }
  }
  return json({ ok: true });
}
