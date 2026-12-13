import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { saveSub, dropSub, hasSub, pushReady, notify, vapidKeys } from "@/lib/push";
import { track } from "@/lib/track";

/** The site's public push key, and whether this user already gets notifications. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ key: pushReady() ? (await vapidKeys())?.pub ?? null : null, on: await hasSub(u.id) });
}

/** Turn notifications on for this device: {sub}. {test:true} sends a test. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.sub) { await saveSub(u.id, b.sub, req.headers.get("user-agent") || ""); await track("push_on", { userId: u.id }); }
    if (b.test || b.sub) await notify(u.id, { title: "🔔 ההתראות פועלות", body: "נודיע לכם כאן כשכרטיס שלכם מוכן וכשיש כרטיסים חדשים בספרייה.", url: "/home", tag: "welcome" });
    return json({ ok: true });
  } catch (e: any) { return fail(e?.message || "לא הצלחתי"); }
}

export async function DELETE(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  if (b.endpoint) await dropSub(String(b.endpoint));
  return json({ ok: true });
}
