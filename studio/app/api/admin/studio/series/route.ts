import { NextResponse } from "next/server";
import { json, fail } from "@/lib/http";
import { one } from "@/lib/db";
import { listSeries, saveSeries } from "@/lib/studio";
import { studioAdmin } from "../_admin";

export const maxDuration = 60;

export async function GET(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  const photo = new URL(req.url).searchParams.get("photo");
  if (photo) {
    const r = await one("select photo from series where id=$1", [photo]);
    if (!r?.photo) return new NextResponse("none", { status: 404 });
    const buf = Buffer.from(r.photo, "base64");
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": buf[0] === 0x89 ? "image/png" : "image/jpeg" } });
  }
  return json({ series: await listSeries() });
}
export async function POST(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  try { return json({ id: await saveSeries(await req.json()) }); } catch (e: any) { return fail(e?.message || "נכשל"); }
}
