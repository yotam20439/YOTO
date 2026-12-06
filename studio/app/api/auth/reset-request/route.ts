import { json } from "@/lib/http";
import { one } from "@/lib/db";
import { pushAdmins, notifyAdmins } from "@/lib/push";
import { track } from "@/lib/track";

/** "Forgot password" without Yoto: the admin is told right away and sends a reset link by hand. Same answer whether the email exists or not. */
export async function POST(req: Request) {
  const { email } = await req.json().catch(() => ({}));
  const e = String(email || "").trim().toLowerCase().slice(0, 200);
  const u = e ? await one("select id, name, email from users where lower(email)=$1 and not blocked", [e]) : null;
  if (u && (await one(`insert into kv(k,v) values($1,$2) on conflict (k) do update set v=$2 where kv.v < $3 returning v`, [`resetreq_${u.id}`, Date.now(), Date.now() - 3600_000]))) {
    const n = { title: "🔑 בקשה לאיפוס סיסמה", body: `${u.name} (${u.email}) לא מצליח/ה להיכנס. מעמוד המשתמש אפשר ליצור קישור לאיפוס ולשלוח לו/ה.`, url: `/admin/users/${u.id}`, tag: `reset-${u.id}` };
    await pushAdmins(n).catch(() => {});
    await notifyAdmins(n).catch(() => {});
    await track("password_help", { userId: u.id });
  }
  return json({ ok: true });
}
