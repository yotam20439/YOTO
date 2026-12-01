import { createUser, startSession } from "@/lib/auth";
import { json, fail } from "@/lib/http";
import { track } from "@/lib/track";

export async function POST(req: Request) {
  try {
    const { email, name, password } = await req.json();
    const u = await createUser(String(email || ""), String(name || ""), String(password || ""));
    await startSession(u.id);
    await track("signup", { userId: u.id });
    return json({ ok: true });
  } catch (e: any) {
    return fail(e.message || "ההרשמה נכשלה");
  }
}
