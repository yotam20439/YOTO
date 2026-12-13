import { HAS_SCHEDULER, ON_RAILWAY } from "@/lib/env";
import { currentUser } from "@/lib/auth";
import { track, visitorId, isAdmin } from "@/lib/track";
import { touchSession } from "@/lib/sessions";
import { q } from "@/lib/db";
import { backgroundRound } from "@/lib/kick";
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
  // the country of this visit, from Vercel (two letters; none on local runs)
  const cc = (req.headers.get("x-vercel-ip-country") || process.env.DEMO_COUNTRY || "").toUpperCase();
  const country = /^[A-Z]{2}$/.test(cc) ? cc : null;
  // "left" (the tab was hidden or closed) only ends the visit's clock below; it doesn't mean the person is on the site
  if (visitor && !b.leave) await q(`insert into presence(visitor,user_id,path,mobile,lang,country,ts) values($1,$2,$3,$4,$5,$6,now())
      on conflict (visitor) do update set user_id=$2, path=$3, mobile=$4, lang=$5, country=$6, ts=now()`,
    [visitor, u?.id || null, path, /mobile|android|iphone/i.test(ua), b.lang === "en" ? "en" : "he", country]).catch(() => {});
  if (u && country) await q("update users set country=$2 where id=$1 and country is distinct from $2", [u.id, country]).catch(() => {});
  // On the live site the background rounds run from the cron at /api/cron/tick every minute, so a visit
  // doesn't pay for them. Vercel crons don't run on previews, so the test site (and local runs) still do them here.
  // background rounds ride on visits only where nothing runs them on a schedule (local, the Vercel test site);
  // Railway before it goes live stays out of it, so nothing runs twice against the live database
  if (!HAS_SCHEDULER && !ON_RAILWAY) await backgroundRound(originOf(req));
  // sessions (how long people stay, how many pages): every page view and ping, but not the admins' own
  const isPage = !b.ping && !b.type && !path.startsWith("/admin");
  if (visitor && (isPage || b.ping) && !(u && isAdmin(u.email))) await touchSession(visitor, u?.id || null, /mobile|android|iphone/i.test(ua), isPage);
  if (b.type === "similar_open" || b.type === "similar_skip") {
    await track(b.type, { userId: u?.id, visitor, path, meta: { id: String(b.meta?.id || "").slice(0, 40), where: String(b.meta?.where || "").slice(0, 10) } });
    return new Response(null, { status: 204 });
  }
  if (b.type === "share_whatsapp") {
    await track("share_whatsapp", { userId: u?.id, visitor, path, meta: { id: String(b.meta?.id || "").slice(0, 40) } });
    return new Response(null, { status: 204 });
  }
  if (b.ping || path.startsWith("/admin")) return new Response(null, { status: 204 });
  const ref = String(b.ref || "").slice(0, 160);
  const from = String(b.from || "").toLowerCase().replace(/[^\p{L}\p{N}_.-]/gu, "").slice(0, 40);
  await track("pageview", {
    userId: u?.id, visitor, path: path.replace(/\/jobs\/[^/]+/, "/jobs/…").replace(/\/cards\/[^/]+/, "/cards/…"),
    meta: { mobile: /mobile|android|iphone/i.test(ua) || undefined, ref: ref || undefined, from: from || undefined },
  });
  return new Response(null, { status: 204 });
}
