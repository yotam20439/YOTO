import { verifyLogin, startSession } from "@/lib/auth";
import { json, fail } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();
    const u = await verifyLogin(String(email || ""), String(password || ""));
    await startSession(u.id);
    return json({ ok: true });
  } catch (e: any) {
    return fail(e.message || "ההתחברות נכשלה", 401);
  }
}
