import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail } from "@/lib/http";
import { one } from "@/lib/db";
import { backupStatus, makeBackup, checkBackup } from "@/lib/backup";

export const maxDuration = 120;
async function admin() { const u = await currentUser().catch(() => null); return u && isAdmin(u.email) ? u : null; }

export async function GET() {
  if (!(await admin())) return fail("אין הרשאה", 403);
  const cron = await one("select v from kv where k='cron_ok'");
  return json({ backups: await backupStatus(), cronAt: cron ? Number(cron.v) : null });
}

/** {action:"backup"} makes a copy now; {action:"check"} opens the newest copy and checks it. */
export async function POST(req: Request) {
  if (!(await admin())) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.action === "backup") { const r = await makeBackup(); return json({ ok: true, bytes: r.bytes }); }
    if (b.action === "check") return json(await checkBackup());
    return fail("פעולה לא מוכרת");
  } catch (e: any) { return fail(e?.message || "נכשל"); }
}
