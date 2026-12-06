import { internalSecret } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Vercel cron at 9:00, 14:00 and 20:00 Israel time: the admin's summary goes out on time even when nobody visits the site. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ok = (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) || req.headers.get("x-internal") === internalSecret();
  if (!ok) return new Response("unauthorized", { status: 401 });
  const n = await (await import("@/lib/push")).adminSummary().catch((e) => { console.error("admin summary", e); return -1; });
  return Response.json({ sent: n });
}
