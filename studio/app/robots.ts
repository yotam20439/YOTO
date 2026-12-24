import type { MetadataRoute } from "next";
import { IS_STAGING } from "@/lib/env";
export const dynamic = "force-dynamic"; // decided when served: the quiet Railway copy and the test site are not indexed

/** Search engines: the public pages (home, library cards, guides, creators), not the private parts. Nothing on the test site. */
export default function robots(): MetadataRoute.Robots {
  const base = process.env.SITE_URL || "https://stud-yo.vercel.app";
  if (IS_STAGING) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: ["/", "/c/", "/explore", "/guide/", "/en/guide/", "/creators", "/api/og/", "/api/img/library/", "/og.png", "/badge/"], disallow: ["/api/", "/admin", "/home", "/new", "/cards/", "/jobs/", "/account", "/family/", "/r/", "/reset", "/email", "/add", "/mix", "/go/"] },
    sitemap: `${base}/sitemap.xml`,
  };
}
