import { json, fail } from "@/lib/http";
import { addRecording } from "@/lib/invites";
import { track } from "@/lib/track";

/** Public, with the link's token: a recording finished uploading. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const b = await req.json().catch(() => ({}));
  try {
    const id = await addRecording(token, String(b.pathname || ""), String(b.title || ""), String(b.from || ""), Number(b.size) || 0);
    await track("invite_recording", { visitor: null, meta: { invite: token } });
    return json({ id });
  } catch (e: any) {
    return fail(e?.message || "השליחה נכשלה");
  }
}
