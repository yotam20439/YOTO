import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin, isOwner, loadRoles, track } from "@/lib/track";
import { q, one } from "@/lib/db";
import { notify } from "@/lib/push";

/** Admin: make a user an admin or a library manager, or take it back. The site's owners (ADMIN_EMAILS) can't be changed here. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const { userId, role } = await req.json().catch(() => ({}));
  if (![null, "", "admin", "librarian"].includes(role)) return fail("תפקיד לא מוכר");
  const t = await one("select id, email, name, role from users where id=$1", [String(userId || "")]);
  if (!t) return fail("לא נמצא", 404);
  if (isOwner(t.email)) return fail("זה מנהל ראשי של האתר, ואת זה משנים רק בהגדרות של Vercel");
  if (t.id === u.id) return fail("אי אפשר לשנות את התפקיד של עצמך");
  await q("update users set role=$2 where id=$1", [t.id, role || null]);
  await loadRoles(true);
  await track("role_set", { userId: u.id, meta: { user: t.id, role: role || null, was: t.role } });
  if (role && role !== t.role) await notify(t.id, { title: role === "admin" ? "🔒 קיבלת הרשאת אדמין" : "📚 את/ה מנהל/ת ספרייה עכשיו", body: role === "admin" ? "התפריט שלך כולל עכשיו את עמוד האדמין." : "בספרייה אפשר עכשיו להסתיר ולהחזיר כרטיסים, לסמן גילים ונושאים ולטפל בדיווחים.", url: role === "admin" ? "/admin" : "/library", tag: "role" }).catch(() => 0);
  return json({ ok: true });
}
