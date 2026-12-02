import { currentUser } from "@/lib/auth";
import { track, visitorId } from "@/lib/track";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless|lighthouse|vercel/i;

export async function POST(req: Request) {
  const ua = req.headers.get("user-agent") || "";
  if (BOT.test(ua)) return new Response(null, { status: 204 });
  let b: any = {};
  try { b = await req.json(); } catch {}
  const path = String(b.path || "/").slice(0, 200);
  if (path.startsWith("/admin")) return new Response(null, { status: 204 });
  const u = await currentUser().catch(() => null);
  const ref = String(b.ref || "").slice(0, 160);
  const from = String(b.from || "").toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 40);
  await track("pageview", {
    userId: u?.id, visitor: await visitorId(true), path: path.replace(/\/jobs\/[^/]+/, "/jobs/…").replace(/\/cards\/[^/]+/, "/cards/…"),
    meta: { mobile: /mobile|android|iphone/i.test(ua) || undefined, ref: ref || undefined, from: from || undefined },
  });
  return new Response(null, { status: 204 });
}
