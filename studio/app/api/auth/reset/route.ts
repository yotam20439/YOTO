import { resetUser, setPassword, startSession, endReset } from "@/lib/auth";
import { json, fail } from "@/lib/http";
import { track } from "@/lib/track";

/** A new password, with the pass given after signing in with Yoto. */
export async function POST(req: Request) {
  const u = await resetUser();
  if (!u) return fail("עבר יותר מדי זמן. התחילו שוב מ\"שכחתי סיסמה\".", 401);
  const { password } = await req.json().catch(() => ({}));
  try {
    await setPassword(u.id, String(password || ""));
  } catch (e: any) { return fail(e.message); }
  await endReset();
  await startSession(u.id);
  await track("password_reset", { userId: u.id });
  return json({ ok: true });
}
