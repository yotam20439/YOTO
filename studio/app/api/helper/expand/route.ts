import { helperUser } from "@/lib/helper";
import { json, fail, originOf } from "@/lib/http";
import { q, one } from "@/lib/db";
import { addItems } from "@/lib/jobs";
import { cleanTitle } from "@/lib/sources";
import { kick } from "@/lib/kick";

export async function POST(req: Request) {
  const u = await helperUser(req);
  if (!u) return fail("bad key", 401);
  const { sourceId, label, entries } = await req.json().catch(() => ({}));
  if (!sourceId) return fail("empty request", 400);
  const s = await one("select s.* from sources s join jobs j on j.id=s.job_id where s.id=$1 and j.user_id=$2", [sourceId, u.id]);
  if (!s) return fail("not found", 404);
  const list = (Array.isArray(entries) ? entries : [])
    .filter((e: any) => e && /^[\w-]{6,20}$/.test(String(e.id)))
    .map((e: any) => ({ title: cleanTitle(String(e.title || "")) || "סרטון", url: `https://www.youtube.com/watch?v=${e.id}`, duration: Math.round(Number(e.duration) || 0), bytes: 0 }))
    .filter((e: any) => !/\b(loop|10 hours)\b|לופ/i.test(e.title));
  const n = await addItems(s.job_id, s.id, "youtube", list);
  await q("update sources set status=$2, label=$3, error=$4 where id=$1", [s.id, n ? "ready" : "error", String(label || "").slice(0, 120) || "יוטיוב", n ? "" : "לא נמצאו סרטונים שאפשר להוריד"]);
  kick(originOf(req), s.job_id);
  return json({ ok: true, added: n });
}
