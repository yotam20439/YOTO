import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { q } from "@/lib/db";
import { isConnected, YotoAuthError } from "@/lib/yoto";
import { listYotoCards, importYotoCards, refreshImported } from "@/lib/yoto-import";
import { track } from "@/lib/track";

export const maxDuration = 60;

const RECONNECT = "החיבור ל-Yoto פג. מחברים מחדש בדף הבית ומנסים שוב.";

/** The Make-Your-Own cards in my Yoto account, and which of them are already here. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!(await isConnected(u.id))) return fail("צריך קודם לחבר את חשבון ה-Yoto", 409);
  try {
    const cards = await listYotoCards(u.id);
    return json({ cards });
  } catch (e: any) {
    if (e instanceof YotoAuthError) return fail(RECONNECT, 409);
    console.error("yoto import list", e);
    return fail("לא הצלחנו לקרוא את הכרטיסים מ-Yoto, נסו שוב בעוד רגע");
  }
}

/** {ids}: bring these cards in (up to 12 a call). {refresh:true}: update cards brought in earlier from Yoto. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!(await isConnected(u.id))) return fail("צריך קודם לחבר את חשבון ה-Yoto", 409);
  const b = await req.json().catch(() => ({}));
  try {
    if (b.refresh) {
      const r = await refreshImported(u.id);
      if (r.updated) await track("yoto_sync", { userId: u.id, meta: r });
      return json(r);
    }
    const ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter((x: string) => /^[\w-]{1,80}$/.test(x));
    if (!ids.length) return fail("לא נבחרו כרטיסים");
    // cards over the track limit: {split} into parts of up to 100, or only a {range} of tracks
    const big: Record<string, any> = {};
    for (const [k, v] of Object.entries(b.big && typeof b.big === "object" ? b.big : {}) as [string, any][]) {
      if (v?.mode === "split") big[k] = { mode: "split" };
      else if (v?.mode === "range") big[k] = { mode: "range", from: Number(v.from) || 1, to: Number(v.to) || 100 };
    }
    const r = await importYotoCards(u.id, ids, big);
    await q("insert into kv(k,v) values($1,0) on conflict (k) do update set v=0", [`yimpn_${u.id}`]);
    if (r.done.length) await track("yoto_import", { userId: u.id, meta: { cards: r.done.length, failed: r.failed.length } });
    return json(r);
  } catch (e: any) {
    if (e instanceof YotoAuthError) return fail(RECONNECT, 409);
    console.error("yoto import", e);
    return fail("הייבוא מ-Yoto נכשל, נסו שוב בעוד רגע");
  }
}
