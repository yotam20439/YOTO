import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { answer, feedback, heard, radioAccess } from "@/lib/radio-test";

/** From someone trying the radio: {answer: "yes"|"no"} to the invitation · {heard: "start"|"minute"} · {feedback: {rating, places, text}}. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const { access } = await radioAccess(u);
  if (access !== "admin" && access !== "tester" && access !== "invited") return fail("לא נמצא", 404);
  try {
    if (b.answer === "yes" || b.answer === "no") await answer(u.id, b.answer === "yes");
    else if (access === "invited") return fail("לא נמצא", 404);
    else if (b.heard) return json({ ask: await heard(u.id, b.heard === "start") });
    else if (b.feedback) await feedback(u.id, u.name, b.feedback);
    else return fail("בקשה לא מוכרת");
    return json({ ok: true });
  } catch (e: any) { return fail(e.message || "נכשל"); }
}
