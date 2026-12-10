import { json, fail } from "@/lib/http";
import { titleOf, similarForLinks } from "@/lib/dedupe";
import { siteUrl } from "@/lib/site";
import { track } from "@/lib/track";

/**
 * For podcast and content creators: a public link to their content in, a ready "add to Yoto" link out.
 * If the content is already a card in the library, the link goes straight to it (one tap for listeners);
 * otherwise it opens a new card with the link already filled in.
 */
export async function POST(req: Request) {
  // public, so a limit per address: enough for any creator, not enough to use it as a fetching service
  if (await (await import("@/lib/http")).overLimit(req, "creator_ip", 30, 60)) return fail("יותר מדי בקשות. אפשר לנסות שוב בעוד שעה.", 429);
  const b = await req.json().catch(() => ({}));
  let url = String(b.url || "").trim();
  if (!/^https?:\/\//i.test(url)) url = url ? `https://${url}` : "";
  try { new URL(url); } catch { return fail("זה לא נראה כמו קישור. מדביקים קישור לפודקאסט, לפלייליסט או לעמוד התוכן."); }
  const base = siteUrl(new URL(req.url).origin);
  const [title, sim] = await Promise.all([titleOf(url).catch(() => ""), similarForLinks("-", [url]).catch(() => [])]);
  const lib = sim.find((m) => m.reason === "link") || null;
  const link = lib ? `${base}/c/${lib.id}?from=creator` : `${base}/add?url=${encodeURIComponent(url)}&from=creator`;
  await track("creator_link", { meta: { url, lib: lib?.id || null } });
  return json({ link, title: title || lib?.title || "", lib: lib ? { id: lib.id, title: lib.title } : null, badge: { he: `${base}/badge/add-to-yoto-he.png`, en: `${base}/badge/add-to-yoto-en.png` } });
}
