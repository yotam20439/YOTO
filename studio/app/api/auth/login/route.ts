import { verifyLogin, startSession } from "@/lib/auth";
import { json, fail, ipOf } from "@/lib/http";
import { track } from "@/lib/track";
import { one, q } from "@/lib/db";

// guessing one common password across many emails: after 20 wrong sign-ins from one network in 15 minutes, it waits
// (the per-email limit in verifyLogin doesn't see that). 20 leaves room for a whole family behind one router.
const NET_FAILS = 20;

export async function POST(req: Request) {
  const ip = ipOf(req);
  const n = await one("select count(*)::int as n from events where type='login_fail_ip' and path=$1 and ts > now() - interval '15 minutes'", [ip]).catch(() => null);
  if (Number(n?.n) >= NET_FAILS) return fail("יותר מדי ניסיונות כניסה מהרשת הזו. אפשר לנסות שוב בעוד רבע שעה, או לבחור \"שכחתי סיסמה\".", 429);
  try {
    const { email, password } = await req.json();
    const u = await verifyLogin(String(email || ""), String(password || ""));
    await startSession(u.id);
    await track("login", { userId: u.id });
    return json({ ok: true });
  } catch (e: any) {
    if (/לא נכונים/.test(String(e?.message))) await q("insert into events(type,path) values('login_fail_ip',$1)", [ip]).catch(() => {});
    return fail(e.message || "ההתחברות נכשלה", 401);
  }
}
