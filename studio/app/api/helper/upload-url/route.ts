import { helperUser } from "@/lib/helper";
import { json, fail } from "@/lib/http";
import { q, one } from "@/lib/db";
import { getUploadUrl } from "@/lib/yoto";

export async function GET(req: Request) {
  const u = await helperUser(req);
  if (!u) return fail("bad key", 401);
  const itemId = new URL(req.url).searchParams.get("item");
  const it = await one("select i.* from items i join jobs j on j.id=i.job_id where i.id=$1 and j.user_id=$2", [itemId, u.id]);
  if (!it) return fail("not found", 404);
  try {
    const { uploadUrl, uploadId } = await getUploadUrl(u.id);
    await q("update items set status='uploading_local', upload_id=$2, updated_at=$3 where id=$1", [it.id, uploadId, Date.now()]);
    return json({ uploadUrl });
  } catch (e: any) {
    return fail(String(e.message || e), 502);
  }
}
