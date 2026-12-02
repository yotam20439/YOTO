import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { findAlternatives, youtubeLines } from "@/lib/alternatives";
import { track } from "@/lib/track";

export const maxDuration = 60;

/** YouTube links → where else the same content can be downloaded from. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  const urls = youtubeLines(String(b.links || "")).slice(0, 8);
  if (!urls.length) return fail("אין כאן קישורים מיוטיוב");
  const results = await Promise.all(urls.map((x) => findAlternatives(x)));
  await track("yt_alternatives", { userId: u.id, meta: { links: urls.length, found: results.filter((r) => r.alts.length).length } });
  return json({ results });
}
