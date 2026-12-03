import { json, fail, originOf } from "@/lib/http";
import { importOriginal } from "@/lib/originals";
import { studioAdmin } from "../_admin";

export const maxDuration = 120;

/** Admin: a finished audio file (an ElevenLabs link, or an uploaded file) becomes a library card or a series episode. */
export async function POST(req: Request) {
  const u = await studioAdmin();
  if (!u) return fail("אין הרשאה", 403);
  try { return json(await importOriginal(u.id, await req.json(), originOf(req))); }
  catch (e: any) { return fail(e?.message || "הייבוא נכשל"); }
}
