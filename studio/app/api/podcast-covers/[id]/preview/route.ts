import { NextResponse } from "next/server";
import { requireUser } from "@/lib/http";

export const maxDuration = 30;

/** How one of the person's cards would look with the new podcast-picture cover (nothing is saved). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { id } = await ctx.params;
  const { eligibleCards, newCoverFor } = await import("@/lib/podcast-art");
  if (!(await eligibleCards(u.id)).some((c) => c.id === id)) return new Response("not found", { status: 404 });
  const png = await newCoverFor(id);
  if (!png) return new Response("not found", { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=3600" } });
}
