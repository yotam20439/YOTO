import { one } from "@/lib/db";
import { IS_STAGING } from "@/lib/env";
import { sendTest } from "@/lib/mail";

/**
 * Test site only (behind Vercel's login): sends the sample email to the site owner, to check the mail settings.
 * At most once every 10 minutes. Says only whether it worked, and the mail server's error if not.
 */
export async function GET() {
  if (!IS_STAGING) return new Response("not found", { status: 404 });
  const owner = (process.env.ADMIN_EMAILS || "").split(/[,\s]+/).filter(Boolean)[0];
  const u = owner ? await one("select id from users where lower(email)=lower($1)", [owner]) : null;
  if (!u) return Response.json({ ok: false, error: "no owner user" });
  const gate = await one(`insert into kv(k,v) values('mail_selftest',$1) on conflict (k) do update set v=$1 where kv.v < $2 returning v`, [Date.now(), Date.now() - 10 * 60_000]);
  if (!gate) return Response.json({ ok: false, error: "sent less than 10 minutes ago" });
  try { await sendTest(u.id); return Response.json({ ok: true, to: owner.replace(/^(.{3}).*@/, "$1…@") }); }
  catch (e: any) { return Response.json({ ok: false, error: String(e?.message || e).replace(/:\/\/[^@]*@/g, "://***@").slice(0, 300) }); }
}
