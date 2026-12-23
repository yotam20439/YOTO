import { NextResponse } from "next/server";
import { requireUser, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The radio's own panel (the Railway service radio-admin), shown inside the site's admin. This passes its page and calls
 * on for admins, and adds the panel's password here on the server, so it never reaches the browser.
 */
const PANEL = (process.env.RADIO_ADMIN_URL || "https://radio-admin-production.up.railway.app").replace(/\/$/, "");
const HERE = "/api/admin/radio";
const MAX = 9.5 * 1024 * 1024; // the site cuts request bodies at 10MB, which would spoil the file without a word
type Ctx = { params: Promise<{ path?: string[] }> };

async function pass(req: Request, { params }: Ctx) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const password = process.env.RADIO_ADMIN_PASSWORD;
  if (!password) return NextResponse.json({ detail: "חסרה ההגדרה RADIO_ADMIN_PASSWORD" }, { status: 503 });
  const path = (await params).path || [];
  if (path.includes("..") || path.includes(".") || (path.length && path[0] !== "api" && path[0] !== "static")) return fail("לא נמצא", 404);
  if (Number(req.headers.get("content-length") || 0) > MAX) return NextResponse.json({ detail: "קובץ מעל 9MB מעלים בפאנל הנפרד של הרדיו" }, { status: 413 });
  const headers = new Headers({ authorization: `Basic ${Buffer.from(`${process.env.RADIO_ADMIN_USERNAME || "admin"}:${password}`).toString("base64")}` });
  // x-radio comes from the panel's own page only: the panel refuses changes without it
  for (const h of ["content-type", "x-radio", "range"]) { const v = req.headers.get(h); if (v) headers.set(h, v); }
  const body = req.method === "GET" ? undefined : await req.arrayBuffer();
  let r: Response;
  try {
    r = await fetch(`${PANEL}/${path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`, { method: req.method, headers, body: body?.byteLength ? body : undefined, cache: "no-store", redirect: "manual", signal: AbortSignal.timeout(280_000) });
  } catch { return NextResponse.json({ detail: "הפאנל של הרדיו לא עונה כרגע" }, { status: 502 }); }
  // never a 401 with a sign-in window: it would ask for the panel's password on the site
  if (r.status === 401) return NextResponse.json({ detail: "הפאנל של הרדיו לא קיבל את הסיסמה" }, { status: 502 });
  const out = new Headers({ "cache-control": "no-store" });
  for (const h of ["content-type", "content-range", "accept-ranges"]) { const v = r.headers.get(h); if (v) out.set(h, v); }
  if (path.length) return new Response(r.body, { status: r.status, headers: out });
  const html = (await r.text()).replace(/(["'`])\/(api|static)\//g, `$1${HERE}/$2/`)
    .replace("</head>", "<style>header.top,.doodles{display:none!important}body{background:none;padding-bottom:90px}</style></head>");
  return new Response(html, { status: r.status, headers: out });
}
export { pass as GET, pass as POST, pass as DELETE };
