import { json } from "@/lib/http";
import { donateUrl } from "@/lib/support";
import { track } from "@/lib/track";
import { currentUser } from "@/lib/auth";

/** Whether there's a way to support the site right now (the button only shows when there is). */
export async function GET() {
  return json({ on: !!(await donateUrl()) });
}

/** A tap on "support": counted (no amount, nothing else), then the payment link. */
export async function POST() {
  const u = await currentUser().catch(() => null);
  await track("donate_click", { userId: u?.id }).catch(() => {});
  return json({ url: await donateUrl() });
}
