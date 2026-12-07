import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { myRequests, requestPersonal, cancelRequest, soonShow, soonSeen, AGES, OCCASIONS, STATUS } from "@/lib/personal";
import { overLimit } from "@/lib/limits";
import { track } from "@/lib/track";
import { isConnected } from "@/lib/yoto";

export async function GET(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  // the home page only asks whether to show the "coming soon" popup
  if (new URL(req.url).searchParams.get("soon") === "1") return json({ show: await soonShow(u.id) });
  const requests = await myRequests(u.id);
  return json({ requests, invited: requests.some((r: any) => r.status === "invited"), ages: AGES, occasions: OCCASIONS, status: STATUS, yoto: await isConnected(u.id) });
}

/** The details for my invitation ({child_name, age, loves, occasion, details}) · {cancel: id} takes them back · {soonSeen:true}. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (b.soonSeen) { await soonSeen(u.id); return json({ ok: true }); }
  if (b.cancel) { await cancelRequest(u.id, String(b.cancel)); return json({ ok: true }); }
  const limit = await overLimit(u, "personal_request");
  if (limit) return fail(limit, 429);
  try {
    const id = await requestPersonal(u.id, b);
    await track("personal_request", { userId: u.id, meta: { id } });
    return json({ id });
  } catch (e: any) { return fail(e.message || "השליחה נכשלה"); }
}
