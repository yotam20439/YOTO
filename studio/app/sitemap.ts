import type { MetadataRoute } from "next";
import { q } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 3600;

/** Every public library card, plus the few public pages. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.SITE_URL || "https://stud-yo.vercel.app";
  const rows = await q("select id, updated_at from library where not hidden order by created_at desc limit 2000").catch(() => []);
  const fixed = ["", "/explore", "/guide/podcast-to-yoto", "/en/guide/podcast-to-yoto", "/creators", "/podcasts", "/about", "/library", "/accessibility", ...(await import("@/lib/partners")).LIVE_PARTNERS.map((x) => `/podcasts/${x.slug}`)].map((p) => ({ url: `${base}${p}`, changeFrequency: "weekly" as const, priority: p ? 0.8 : 1 }));
  return [...fixed, ...rows.map((r) => ({ url: `${base}/c/${r.id}`, lastModified: new Date(Number(r.updated_at) || Date.now()), changeFrequency: "weekly" as const, priority: 0.6 }))];
}
