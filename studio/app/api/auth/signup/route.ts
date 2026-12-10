import { createUser, startSession } from "@/lib/auth";
import { json, fail } from "@/lib/http";
import { track } from "@/lib/track";

export async function POST(req: Request) {
  try {
    // opening many accounts from one address: a few an hour is plenty for a family
    if (await (await import("@/lib/http")).overLimit(req, "signup_ip", 6, 60)) return fail("נפתחו כבר כמה חשבונות מהרשת הזו בשעה האחרונה. אפשר לנסות שוב מאוחר יותר.", 429);
    const { email, name, password, emailOk } = await req.json();
    const u = await createUser(String(email || ""), String(name || ""), String(password || ""));
    await startSession(u.id);
    await track("signup", { userId: u.id });
    // emails only with a yes (an unticked box by default)
    if (emailOk === true) await (await import("@/lib/mail")).setEmailOk(u.id, true, "signup");
    else await (await import("@/lib/db")).q("update users set email_asked=$2 where id=$1", [u.id, Date.now()]); // answered at sign-up: not asked again
    return json({ ok: true });
  } catch (e: any) {
    return fail(e.message || "ההרשמה נכשלה");
  }
}
