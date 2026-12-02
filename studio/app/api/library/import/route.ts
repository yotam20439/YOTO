import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { kickStore } from "@/lib/shelf-store";
import { isAdmin } from "@/lib/track";
import { importFromYoto } from "@/lib/library";
import { isConnected } from "@/lib/yoto";

export const maxDuration = 300;

/** Admin: put every card already made (on the site or elsewhere) on the shelf, read straight from Yoto. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  if (!(await isConnected(u.id))) return fail("צריך לחבר קודם את חשבון ה-Yoto", 409);
  const b = await req.json().catch(() => ({}));
  try {
    const report = await importFromYoto(u.id, String(b.links || "").split(/\s+/));
    kickStore(originOf(req));
    return json(report);
  } catch (e: any) {
    return fail(e?.message || "הייבוא נכשל");
  }
}
