import { json } from "@/lib/http";
import { donateUrl, supportAskShow, supportAskSeen } from "@/lib/support";
import { track } from "@/lib/track";
import { currentUser } from "@/lib/auth";

/** Whether there's a way to support the site right now · ?ask=1: whether to show me the one-time thank-you nudge. */
export async function GET(req: Request) {
  if (new URL(req.url).searchParams.get("ask") === "1") {
    const u = await currentUser().catch(() => null);
    return json(u ? await supportAskShow(u.id) : { show: false, n: 0 });
  }
  return json({ on: !!(await donateUrl()) });
}

/** A tap on "support": counted (no amount, nothing else), then the payment link · {seen:true}: the nudge was answered. */
export async function POST(req: Request) {
  const u = await currentUser().catch(() => null);
  const b = await req.json().catch(() => ({}));
  if (b.seen) { if (u) await supportAskSeen(u.id); return json({ ok: true }); }
  await track("donate_click", { userId: u?.id, meta: b.from ? { from: String(b.from).slice(0, 20) } : undefined }).catch(() => {});
  return json({ url: await donateUrl() });
}
