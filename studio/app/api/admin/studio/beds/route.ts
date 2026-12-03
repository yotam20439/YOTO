import { NextResponse } from "next/server";
import { json, fail } from "@/lib/http";
import { listBeds, addBed, deleteBed, bedPath } from "@/lib/studio";
import { readStored } from "@/lib/shelf-store";
import { studioAdmin } from "../_admin";

export const maxDuration = 120;

/** Background sounds: the list, or one of them to listen to (?play=id). */
export async function GET(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  const play = new URL(req.url).searchParams.get("play");
  if (play) {
    const p = await bedPath(play);
    if (!p) return new NextResponse("not found", { status: 404 });
    const buf = await readStored(p);
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(buf.length), "Cache-Control": "private, max-age=600" } });
  }
  return json({ beds: await listBeds() });
}
export async function POST(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  try { return json({ id: await addBed(await req.json()) }); } catch (e: any) { return fail(e?.message || "נכשל"); }
}
export async function DELETE(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  await deleteBed(new URL(req.url).searchParams.get("id") || "");
  return json({ ok: true });
}
