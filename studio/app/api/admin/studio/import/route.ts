import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail } from "@/lib/http";
import { importOriginal } from "@/lib/originals";

export const maxDuration = 120;

/** Admin: a finished audio file from ElevenLabs (by its link) becomes one of our library cards. */
export async function POST(req: Request) {
  const u = await currentUser().catch(() => null);
  if (!u || !isAdmin(u.email)) return fail("אין הרשאה", 403);
  try { return json(await importOriginal(u.id, await req.json())); }
  catch (e: any) { return fail(e?.message || "הייבוא נכשל"); }
}
