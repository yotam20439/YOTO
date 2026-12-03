import { json, fail } from "@/lib/http";
import { liveInvite, directUpload, saveLocal } from "@/lib/invites";
import { newId } from "@/lib/db";

/** Local testing only (no Vercel Blob): the recording is sent straight here. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  if (!directUpload()) return fail("not here", 404);
  const { token } = await ctx.params;
  if (!(await liveInvite(token))) return fail("הקישור הזה כבר לא פעיל", 404);
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > 100 * 1024 * 1024) return fail("קובץ לא תקין");
  const pathname = `inv/${token}/${newId()}.wav`;
  await saveLocal(pathname, buf);
  return json({ pathname });
}
