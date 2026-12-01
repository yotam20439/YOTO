import { currentUser } from "@/lib/auth";
import { track, visitorId } from "@/lib/track";

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse|vercel/i;

export async function POST(req: Request) {
  if (BOT.test(req.headers.get("user-agent") || "")) return new Response(null, { status: 204 });
  let path = "/";
  try { path = String((await req.json()).path || "/").slice(0, 200); } catch {}
  if (path.startsWith("/admin")) return new Response(null, { status: 204 });
  const u = await currentUser().catch(() => null);
  const ref = (req.headers.get("referer") || "");
  await track("pageview", { userId: u?.id, visitor: await visitorId(true), path: path.replace(/\/jobs\/[^/]+/, "/jobs/…"), meta: { mobile: /mobile|android|iphone/i.test(req.headers.get("user-agent") || "") || undefined, ref: ref && !ref.includes(new URL(req.url).host) ? ref.slice(0, 120) : undefined } });
  return new Response(null, { status: 204 });
}
