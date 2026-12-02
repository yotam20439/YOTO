import { overLimit } from "@/lib/limits";
import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { listRequests, addRequest } from "@/lib/requests";
import { track } from "@/lib/track";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ requests: await listRequests(u.id) });
}

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const limit = await overLimit(u, "library_request");
  if (limit) return fail(limit, 429);
  try {
    const id = await addRequest(u.id, String((await req.json().catch(() => ({}))).text || ""));
    await track("library_request", { userId: u.id, meta: { id } });
    return json({ id });
  } catch (e: any) { return fail(e?.message || "לא הצלחתי לשמור"); }
}
