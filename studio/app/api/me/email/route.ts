import { NextResponse } from "next/server";
import { requireUser, json } from "@/lib/http";
import { answerAsk } from "@/lib/mail";

/** The answer to the on-site question about occasional emails: {yes:true|false}. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  await answerAsk(u.id, b.yes === true);
  return json({ ok: true });
}
