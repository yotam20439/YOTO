import { NextResponse, type NextRequest } from "next/server";

/** The old address keeps working: every visit to it moves to the same page on the new one (308 keeps POSTs as POSTs). */
const OLD = new Set(["yoto-studio.vercel.app", "myoto-five.vercel.app"]);
const NEW = "stud-yo.vercel.app";
const SOON_HOSTS = new Set(["myostudio.net", "www.myostudio.net"]);
/**
 * The move to Railway: once MOVED_TO (e.g. https://myostudio.net) is set on Vercel, every Vercel address sends its
 * visitors to the same page there. Off until then (the Railway copy's database isn't the live one before the move).
 */
const movedTo = () => (!process.env.RAILWAY_ENVIRONMENT && /^https:\/\/[a-z0-9.-]+$/i.test(process.env.MOVED_TO || "") ? process.env.MOVED_TO! : "");

// what keeps working while the site is in maintenance: signing in, files, calls the site makes to itself and scheduled jobs
// (those check their own secret), the visit beacon (it runs the background work), audio of personal cards, podcast feeds
const OPEN = /^\/(\.well-known\/|_next\/|api\/(auth\/|t$|cron\/|feed|personal\/[^/]+\/a\/|yoto\/callback)|favicon|icon|apple-icon|manifest|robots\.txt|sw\.js|[\w-]+\.(png|svg|ico|webmanifest|js|css|woff2?)$)/;

async function closedFor(req: NextRequest): Promise<boolean> {
  const p = req.nextUrl.pathname;
  if (OPEN.test(p)) return false;
  const inner = req.headers.get("x-internal");
  if (inner) {
    // the site's calls to itself carry its secret; a made-up header doesn't get through
    const { internalSecret } = await import("./lib/auth");
    const { timingSafeEqual } = await import("node:crypto");
    const a = Buffer.from(inner), b = Buffer.from(internalSecret());
    if (a.length === b.length && timingSafeEqual(a, b)) return false;
  }
  if (p === "/" && req.nextUrl.searchParams.has("login")) return false;
  const { maintenanceOn } = await import("./lib/maintenance");
  if (!(await maintenanceOn())) return false;
  const { emailFromSession, SESSION_COOKIE } = await import("./lib/auth");
  const email = await emailFromSession(req.cookies.get(SESSION_COOKIE)?.value);
  return !(await import("./lib/track")).isOwner(email);
}

/**
 * A script policy for pages: only the site's own scripts, each page view with a fresh nonce that Next puts on its
 * scripts. Sent as Report-Only for now: browsers report what it would have blocked (to /api/csp-report, in the
 * server log) without blocking anything. Once the reports are clean, the header name changes to enforce it.
 * The always-on protections (frame-ancestors, base-uri, object-src, form-action) are enforced in next.config.mjs.
 */
const CSP_ENFORCE = process.env.CSP_ENFORCE === "1";
function withCsp(req: NextRequest) {
  const p = req.nextUrl.pathname;
  if (p.startsWith("/api/") || p.startsWith("/_next/") || req.headers.get("next-router-prefetch") || req.headers.get("purpose") === "prefetch") return NextResponse.next();
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const dev = process.env.NODE_ENV === "development";
  const csp = [
    "default-src 'self'",
    // 'self' and not 'strict-dynamic': Cloudflare (in front of myostudio.net) adds its own script from
    // /cdn-cgi/ on pages with an email address, without our nonce; it comes from the site's own address
    `script-src 'self' 'nonce-${nonce}'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "connect-src 'self' https://radio.myostudio.net",
    "font-src 'self' data: https://fonts.gstatic.com",
    "worker-src 'self'",
    "manifest-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
    "report-uri /api/csp-report",
  ].join("; ");
  const headers = new Headers(req.headers);
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", csp); // Next reads the nonce from here and puts it on its scripts
  const res = NextResponse.next({ request: { headers } });
  res.headers.set(CSP_ENFORCE ? "Content-Security-Policy" : "Content-Security-Policy-Report-Only", csp);
  return res;
}

export async function proxy(req: NextRequest) {
  const host = (req.headers.get("host") || "").toLowerCase();
  // the Android app's proof that this site owns it (Digital Asset Links), answered by /api/assetlinks
  if (req.nextUrl.pathname === "/.well-known/assetlinks.json") return NextResponse.rewrite(new URL("/api/assetlinks", req.url));
  const moved = movedTo();
  if (moved) {
    const p = req.nextUrl.pathname;
    // Vercel's scheduled jobs stop here: the background work now runs on the new site
    if (p.startsWith("/api/cron/")) return NextResponse.json({ moved: true });
    const dest = new URL(p + req.nextUrl.search, moved);
    // the PC helper has this address baked in and may resend a redirected POST without its body: pass its calls on as they are
    if (p.startsWith("/api/helper")) return NextResponse.rewrite(dest);
    // pages get a mark, so an app installed from the old address can suggest reinstalling (for notifications on iPhone)
    if (!p.startsWith("/api/") && req.method === "GET") dest.searchParams.set("oldapp", "1");
    return NextResponse.redirect(dest, 308);
  }
  // the new address shows the building site until the site moves there (Railway with SITE_LIVE=1); files and the
  // site's own calls still go through, and the Railway test address keeps showing the whole site for testing
  if (SOON_HOSTS.has(host) && !(process.env.RAILWAY_ENVIRONMENT && process.env.SITE_LIVE === "1") && !/^\/(_next\/|soon\/|favicon|icon|apple-icon|robots\.txt)/.test(req.nextUrl.pathname)) {
    const { SOON_HTML } = await import("./lib/soon");
    return new NextResponse(SOON_HTML, { status: 200, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  }
  if (!OLD.has(host)) {
    if (await closedFor(req)) {
      const { MAINTENANCE_HTML } = await import("./lib/maintenance");
      if (req.nextUrl.pathname.startsWith("/api/")) return NextResponse.json({ error: "האתר בתחזוקה. נחזור בקרוב." }, { status: 503 });
      return new NextResponse(MAINTENANCE_HTML, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "3600", "cache-control": "no-store" } });
    }
    return withCsp(req);
  }
  // The PC helper has the address it was downloaded from baked in. A redirect can make it resend a POST without its body,
  // so its calls are answered right here instead of being sent on (it signs in with its key, not a cookie).
  if (req.nextUrl.pathname.startsWith("/api/helper")) return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, `https://${NEW}`);
  // pages (not API calls) get a mark, so an app installed from the old address can suggest reinstalling (for notifications on iPhone)
  if (!req.nextUrl.pathname.startsWith("/api/") && req.method === "GET") url.searchParams.set("oldapp", "1");
  return NextResponse.redirect(url, 308);
}

export const config = { matcher: "/:path*" };
