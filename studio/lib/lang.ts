import { cookies, headers } from "next/headers";
import { currentUser } from "./auth";

/**
 * The page's language: the one chosen in the account (any device), then in this browser; otherwise the device's
 * language, Hebrew for a Hebrew system and English for any other. Link previews and search engines get Hebrew.
 */
export async function pageLang(): Promise<{ lang: "he" | "en"; user: Awaited<ReturnType<typeof currentUser>>; saved: string | null; cookie?: string }> {
  const cookie = (await cookies()).get("ys_lang")?.value;
  const user = await currentUser().catch(() => null);
  const saved = user?.lang === "en" || user?.lang === "he" ? user.lang : null;
  const chosen = saved || cookie;
  const h = await headers();
  const accept = (h.get("accept-language") || "he").toLowerCase();
  const bot = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview|vercel/i.test(h.get("user-agent") || "");
  const lang = chosen === "en" || chosen === "he" ? chosen : bot || /^(he|iw)\b/.test(accept) || !accept ? "he" : "en";
  return { lang, user, saved, cookie };
}
