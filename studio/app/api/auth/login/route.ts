import { verifyLogin, startSession } from "@/lib/auth";
import { json, fail } from "@/lib/http";
import { track } from "@/lib/track";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();
    const u = await verifyLogin(String(email || ""), String(password || ""));
    await startSession(u.id);
    await track("login", { userId: u.id });
    return json({ ok: true });
  } catch (e: any) {
    return fail(e.message || "ההתחברות נכשלה", 401);
  }
}
