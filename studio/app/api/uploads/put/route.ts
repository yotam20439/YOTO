import { currentUser } from "@/lib/auth";
import { liveInvite } from "@/lib/invites";
import { r2Ready, r2Put } from "@/lib/r2";

export const dynamic = "force-dynamic";
const MAX = 100 * 1024 * 1024;
const fail = (error: string, status = 400) => Response.json({ error }, { status });

/**
 * A file from the browser (audio from the phone or computer, a recording from an invite link, studio audio),
 * sent here in one request and saved in private storage (R2). The same paths and permissions as before:
 * inv/<link>/… needs a live invite link, studio/… the admin, u/<user>/… that user. A random part is added to the
 * name, so two files with the same name don't overwrite each other. Answers the stored path.
 */
export async function PUT(req: Request) {
  if (!r2Ready()) return fail("האחסון לא מוגדר", 503);
  const asked = new URL(req.url).searchParams.get("path") || "";
  if (!asked || asked.length > 200 || asked.includes("..") || asked.startsWith("/")) return fail("נתיב לא מורשה");
  const type = (req.headers.get("content-type") || "application/octet-stream").split(";")[0].trim().toLowerCase();
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX) return fail("גדול מ-100MB");
  const inv = /^inv\/(v_[\w-]{10,40})\//.exec(asked);
  if (inv) {
    if (!(await liveInvite(inv[1]))) return fail("הקישור הזה כבר לא פעיל", 403);
  } else {
    const u = await currentUser();
    if (asked.startsWith("studio/")) {
      const { isAdmin } = await import("@/lib/track");
      if (!u || !isAdmin(u.email)) return fail("אין הרשאה", 403);
    } else {
      if (!u) return fail("צריך להתחבר", 401);
      if (!asked.startsWith(`u/${u.id}/`)) return fail("נתיב לא מורשה", 403);
    }
  }
  if (!/^audio\//.test(type) && type !== "video/mp4" && type !== "application/octet-stream") return fail("אפשר להעלות רק קבצי שמע");
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length) return fail("הקובץ ריק");
  if (buf.length > MAX) return fail("גדול מ-100MB");
  const key = asked.replace(/(\.[a-z0-9]{1,5})?$/i, (x) => `-${Math.random().toString(36).slice(2, 12)}${x}`);
  try { await r2Put(key, buf, type); }
  catch (e) { console.error("upload put", e); return fail("ההעלאה נכשלה", 502); }
  return Response.json({ pathname: key });
}
