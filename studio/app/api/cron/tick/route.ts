import { internalSecret } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Vercel cron every 5 minutes: the site's background rounds (stalled jobs, review reminders, the watch with its
 * alerts, the weekly new-cards round). They used to run on every visit and every minute's ping from each open tab.
 */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ok = (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) || req.headers.get("x-internal") === internalSecret();
  if (!ok) return new Response("unauthorized", { status: 401 });
  const { backgroundRound } = await import("@/lib/kick");
  const { siteUrl } = await import("@/lib/site");
  await backgroundRound(siteUrl(new URL(req.url).origin));
  return Response.json({ ok: true });
}
