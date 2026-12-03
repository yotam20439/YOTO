import { json, fail } from "@/lib/http";
import { put } from "@/lib/shelf-store";
import { newId } from "@/lib/db";
import { studioAdmin } from "../_admin";

/** Admin: a small audio file sent straight here (up to ~4MB; bigger files go to storage from the browser). */
export async function POST(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length < 1000) return fail("הקובץ ריק");
  const p = await put(`studio/uploads/${newId()}.mp3`, buf, "audio/mpeg");
  return json({ path: p });
}
