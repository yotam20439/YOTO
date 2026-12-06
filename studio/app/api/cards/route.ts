import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { q } from "@/lib/db";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  // in a family account everyone sees the family's cards (they are all on the same Yoto); only your own are editable here
  const ids = await (await import("@/lib/family")).familyIds(u.id);
  const cards = await q("select c.id, c.job_id, c.idx, c.title, c.yoto_card_id, c.created_at, c.updated_at, c.user_id, us.name as by from cards c join users us on us.id=c.user_id where c.user_id = any($1) and c.status='done' order by c.created_at desc", [ids]);
  const out = [];
  for (const c of cards) {
    const tracks = await q("select title, icon, duration from items where job_id=$1 and included and card_idx=$2 and status='ready' order by pos", [c.job_id, c.idx]);
    out.push({ ...c, tracks, mine: c.user_id === u.id, by: c.user_id === u.id ? undefined : c.by, user_id: undefined });
  }
  return json({ cards: out });
}
