import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isConnected, YotoAuthError } from "@/lib/yoto";
import { mixSources, createMix, MIX_MAX } from "@/lib/mixcards";
import { overLimit } from "@/lib/limits";
import { track } from "@/lib/track";

export const maxDuration = 60;

const RECONNECT = "החיבור ל-Yoto פג. מחברים מחדש בדף הבית ומנסים שוב.";

/** My cards and their tracks, to pick from. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  return json({ cards: await mixSources(u.id), max: MIX_MAX, yoto: await isConnected(u.id) });
}

/** {title, items}: a new card with these tracks, in this order. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!(await isConnected(u.id))) return fail("צריך קודם לחבר את חשבון ה-Yoto", 409);
  const limit = await overLimit(u, "mix");
  if (limit) return fail(limit, 429);
  const b = await req.json().catch(() => ({}));
  try {
    const id = await createMix(u.id, String(b.title || ""), Array.isArray(b.items) ? b.items : []);
    await track("mix", { userId: u.id, meta: { tracks: (b.items || []).length } });
    return json({ id });
  } catch (e: any) {
    if (e instanceof YotoAuthError) return fail(RECONNECT, 409);
    return fail(e.message || "יצירת המיקס נכשלה");
  }
}
