import { NextResponse } from "next/server";
import { requireUser, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { userReport, summaryText } from "@/lib/userdata";

/** Admin: everything kept about one user, as a JSON file to send them on request. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const { id } = await params;
  const r = await userReport(id);
  if (!r) return fail("לא נמצא", 404);
  const body = JSON.stringify({ about: "Yoto Studio – the data we keep about you", summaryText: summaryText(r), ...r }, null, 2);
  return new NextResponse(body, { headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Disposition": `attachment; filename="yoto-studio-data-${id}.json"`,
    "Cache-Control": "no-store",
  } });
}
