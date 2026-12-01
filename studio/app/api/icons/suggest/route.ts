import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { publicIcons, chooseOfficial } from "@/lib/yoto-icons";
import { chooseIcons } from "@/lib/art";

/** Suggested icon for every track, card by card: { [itemId]: { ref, title } }. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { cards } = await req.json();
  const lib = await publicIcons(u.id).catch(() => []);
  const out: Record<string, { ref: string; title: string }> = {};
  for (const c of Array.isArray(cards) ? cards : []) {
    const items = (c.items || []).slice(0, 100);
    const titles = items.map((i: any) => String(i.title || ""));
    const off = chooseOfficial(titles, String(c.title || ""), lib);
    const own = chooseIcons(titles, String(c.title || ""));
    items.forEach((it: any, i: number) => { out[it.id] = off[i] ? { ref: `y:${off[i]!.id}`, title: off[i]!.title } : { ref: own[i], title: own[i] }; });
  }
  return json({ icons: out, official: lib.length });
}
