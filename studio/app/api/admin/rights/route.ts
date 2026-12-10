import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin } from "@/lib/track";
import { q } from "@/lib/db";
import { scanRights } from "@/lib/rights";

/**
 * Admin, the copyright look: {scan:true} runs it now; {words} saves the extra words to look for;
 * {cardId, ok:true} marks a card's flags as fine (they won't come back for the same reasons).
 */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  if (typeof b.words === "string") {
    await q("insert into settings(k,v,updated_at) values('rights_words',$1,$2) on conflict (k) do update set v=$1, updated_at=$2", [b.words.slice(0, 4000), Date.now()]);
  }
  if (b.cardId && b.ok === true) {
    await q("update rights_flags set status='ok' where card_id=$1", [String(b.cardId)]);
    return json({ ok: true });
  }
  if (b.scan || typeof b.words === "string") return json({ ok: true, ...(await scanRights()) });
  return fail("מה לעשות?", 400);
}
