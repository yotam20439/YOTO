import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { q } from "@/lib/db";

export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const cards = await q("select id, job_id, idx, title, yoto_card_id, created_at, updated_at from cards where user_id=$1 and status='done' order by created_at desc", [u.id]);
  const out = [];
  for (const c of cards) {
    const tracks = await q("select title, icon, duration from items where job_id=$1 and included and card_idx=$2 and status='ready' order by pos", [c.job_id, c.idx]);
    out.push({ ...c, tracks });
  }
  return json({ cards: out });
}
