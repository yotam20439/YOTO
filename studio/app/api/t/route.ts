import { currentUser } from "@/lib/auth";
import { track, visitorId } from "@/lib/track";
import { q } from "@/lib/db";
import { kickStale, remindReview } from "@/lib/kick";
import { originOf } from "@/lib/http";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|vercel/i;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT.test(ua)) return new Response(null, { status: 204 });
  let b: any = {};
  try { b = await req.json(); } catch {}
  const path = String(b.path || "/").slice(0, 200);
  const u = await currentUser().catch(() => null);
  // who is on the site right now: one row per browser, refreshed by each page view and a ping every minute
  const visitor = await visitorId(true);
  if (visitor) await q(`insert into presence(visitor,user_id,path,mobile,lang,ts) values($1,$2,$3,$4,$5,now())
      on conflict (visitor) do update set user_id=$2, path=$3, mobile=$4, lang=$5, ts=now()`,
    [visitor, u?.id || null, path, /mobile|android|iphone/i.test(ua), b.lang === "en" ? "en" : "he"]).catch(() => {});
  await kickStale(originOf(req)).catch(() => {});
  await remindReview().catch(() => {});
  await (await import("@/lib/watch")).watch().catch((e) => console.error("watch", e));
  await (await import("@/lib/digest")).weeklyDigest().catch((e) => console.error("digest", e));
  if (b.ping || path.startsWith("/admin")) return new Response(null, { status: 204 });
  const ref = String(b.ref || "").slice(0, 160);
  const from = String(b.from || "").toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 40);
  await track("pageview", {
    userId: u?.id, visitor, path: path.replace(/\/jobs\/[^/]+/, "/jobs/…").replace(/\/cards\/[^/]+/, "/cards/…"),
    meta: { mobile: /mobile|android|iphone/i.test(ua) || undefined, ref: ref || undefined, from: from || undefined },
  });
  return new Response(null, { status: 204 });
}
