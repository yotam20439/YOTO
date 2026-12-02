import { after } from "next/server";
import { json, fail } from "@/lib/http";
import { dueCards, checkCard } from "@/lib/follow";
import { internalSecret } from "@/lib/auth";
import { kick } from "@/lib/kick";
import { track } from "@/lib/track";

export const maxDuration = 300;

/** Daily (Vercel Cron): new episodes for every card that follows a podcast. */
export async function GET(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const ok = (process.env.CRON_SECRET && auth === `Bearer ${process.env.CRON_SECRET}`) || req.headers.get("x-internal") === internalSecret();
  if (!ok) return fail("forbidden", 403);
  const origin = new URL(req.url).origin;
  const t0 = Date.now();
  let checked = 0, added = 0;
  for (const c of await dueCards()) {
    if (Date.now() - t0 > 240_000) break;
    try {
      const n = await checkCard(c.id);
      checked++; added += n;
      if (n) kick(origin, c.job_id);
    } catch (e) { console.error("follow check", c.id, e); }
  }
  after(() => track("follow_round", { visitor: null, meta: { checked, added } }));
  return json({ checked, added });
}
