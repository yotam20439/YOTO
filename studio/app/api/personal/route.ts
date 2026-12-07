import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { myRequests, requestPersonal, cancelRequest, pilotOpen, AGES, OCCASIONS, STATUS } from "@/lib/personal";
import { overLimit } from "@/lib/limits";
import { track } from "@/lib/track";
import { isConnected } from "@/lib/yoto";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ requests: await myRequests(u.id), open: await pilotOpen(), ages: AGES, occasions: OCCASIONS, status: STATUS, yoto: await isConnected(u.id) });
}

/** A new request ({child_name, age, loves, occasion, details}), or {cancel: id} for one nobody started on. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (b.cancel) { await cancelRequest(u.id, String(b.cancel)); return json({ ok: true }); }
  const limit = await overLimit(u, "personal_request");
  if (limit) return fail(limit, 429);
  try {
    const id = await requestPersonal(u.id, b);
    await track("personal_request", { userId: u.id, meta: { id } });
    return json({ id });
  } catch (e: any) { return fail(e.message || "השליחה נכשלה"); }
}
