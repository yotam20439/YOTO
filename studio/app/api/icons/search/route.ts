import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { publicIcons, searchIcons } from "@/lib/yoto-icons";
import { ICON_NAMES } from "@/lib/art";

/** Search the official Yoto icon library (Hebrew or English); our own pixel icons are offered too. */
export async function GET(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const text = (new URL(req.url).searchParams.get("q") || "").slice(0, 60);
  const lib = await publicIcons(u.id).catch(() => []);
  const found = text ? searchIcons(lib, text, 80) : lib.slice(0, 80);
  const own = ICON_NAMES.filter((n) => !text || n.includes(text.toLowerCase())).slice(0, text ? 20 : 0);
  return json({ icons: [...found.map((i) => ({ ref: `y:${i.id}`, title: i.title })), ...own.map((n) => ({ ref: n, title: n }))], total: lib.length });
}
