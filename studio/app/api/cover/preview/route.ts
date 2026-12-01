import { NextResponse } from "next/server";
import { requireUser } from "@/lib/http";
import { coverPng, chooseIcons, ICON_NAMES } from "@/lib/art";
import { cleanPhoto, cleanTheme } from "@/lib/jobs";

export const maxDuration = 30;

/** Live cover preview while choosing a background. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const title = String(b.title || "הכרטיס שלי").slice(0, 60);
  const refs = (Array.isArray(b.icons) ? b.icons : []).filter((r: any) => typeof r === "string" && (r.startsWith("y:") || ICON_NAMES.includes(r))).slice(0, 12);
  const art = chooseIcons(Array.isArray(b.titles) ? b.titles.slice(0, 20).map(String) : [title], title);
  const photo = cleanPhoto(b.photo);
  const png = await coverPng(title, "", art, title, { theme: cleanTheme(b.theme) || undefined, photo: photo ? Buffer.from(photo, "base64") : null, iconRefs: refs });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
}
