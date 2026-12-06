import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { joinFamily } from "@/lib/family";
import { track } from "@/lib/track";
import { notify } from "@/lib/push";

export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const { token } = await req.json().catch(() => ({}));
  try {
    const i = await joinFamily(u.id, String(token || ""));
    await track("family_join", { userId: u.id, meta: { family: i.family_id } });
    await notify(i.owner_id, { title: `👵 ${u.name} הצטרף/ה לחשבון המשפחתי`, body: "מעכשיו הכרטיסים שיצור/תיצור יעלו גם לחשבון ה-Yoto שלך.", url: "/account#family", tag: "family" }).catch(() => 0);
    return json({ ok: true });
  } catch (e: any) { return fail(e.message); }
}
