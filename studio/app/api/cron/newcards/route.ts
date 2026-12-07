import { internalSecret } from "@/lib/auth";
import { weeklyDigest } from "@/lib/digest";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

/** Vercel cron, every evening (~18:15 Israel time): "new in the library" pushes, even on an evening nobody visits the site. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ok = (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) || req.headers.get("x-internal") === internalSecret();
  if (!ok) return new Response("unauthorized", { status: 401 });
  await (await import("@/lib/push")).adminSummary().catch((e) => console.error("admin summary", e));
  const sent = await weeklyDigest().catch((e) => { console.error("newcards", e); return -1; });
  // the "first card" email, only to people who agreed to emails
  const mails = await (await import("@/lib/mail")).starterRound().catch((e) => { console.error("starter mails", e); return -1; });
  return Response.json({ sent, mails });
}
