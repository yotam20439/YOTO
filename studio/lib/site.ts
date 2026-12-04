/**
 * The site's public address, for links we hand out (cards, recording links, feeds, the helper).
 * SITE_URL is the current name (stud-yo.vercel.app since 4 Dec); the Yoto login keeps using APP_URL,
 * the address registered with Yoto, until the new one is added there too.
 */
export function siteUrl(origin = ""): string {
  return (process.env.SITE_URL || process.env.APP_URL || origin).replace(/\/$/, "");
}
