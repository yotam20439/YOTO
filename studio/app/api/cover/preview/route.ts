import { NextResponse } from "next/server";
import { requireUser } from "@/lib/http";
import { coverPng, chooseIcons, ICON_NAMES } from "@/lib/art";
import { cleanPhoto, cleanTheme } from "@/lib/jobs";
import { autoThemes } from "@/lib/variety";
import { THEMES, PODCAST_THEME } from "@/lib/art";
import { one } from "@/lib/db";

export const maxDuration = 30;

/** Live cover preview while choosing a background. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const title = String(b.title || "הכרטיס שלי").slice(0, 60);
  const refs = (Array.isArray(b.icons) ? b.icons : []).filter((r: any) => typeof r === "string" && (r.startsWith("y:") || ICON_NAMES.includes(r))).slice(0, 12);
  const icons = chooseIcons(Array.isArray(b.titles) ? b.titles.slice(0, 20).map(String) : [title], title);
  const photo = cleanPhoto(b.photo);
  let theme = cleanTheme(b.theme);
  // the podcast's own picture: from one of the person's job sources (while reviewing) or one of their cards (editing)
  let art: Buffer | null = null;
  if (!photo && (!theme || theme === "podcast")) {
    const pa = await import("@/lib/podcast-art");
    const url = typeof b.artSource === "string" ? await pa.sourceArtUrl(b.artSource, u.id)
      // an existing card: only when "podcast picture" is chosen (saving it on "automatic" picks a regular background)
      : theme === "podcast" && typeof b.artCard === "string" && (await one("select 1 from cards where id=$1 and user_id = any($2)", [b.artCard, await (await import("@/lib/family")).familyIds(u.id)])) ? await pa.cardArtUrl(b.artCard) : null;
    art = await pa.artBytes(url);
    if (art) theme = "podcast";
  }
  if (!theme && !photo) {
    // "automatic": the same choice the server will make when the cards are created (cards in one batch never share)
    const batch: string[] = Array.isArray(b.batch) && b.batch.length ? b.batch.slice(0, 20).map(String) : [title];
    const slot = Math.max(0, Math.min(batch.length - 1, Number(b.slot) || 0));
    theme = (await autoThemes(u.id, batch))[slot];
  }
  const png = await coverPng(title, "", icons, title, { theme: theme || undefined, photo: photo ? Buffer.from(photo, "base64") : null, iconRefs: refs, art });
  const name = theme === "podcast" && art ? PODCAST_THEME.name : theme ? THEMES[theme]?.name || "" : "";
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store", "X-Theme": theme || "", "X-Theme-Name": encodeURIComponent(name) } });
}
