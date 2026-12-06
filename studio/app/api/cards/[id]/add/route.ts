import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { previewLinks, appendToCard } from "@/lib/append";
import { kick } from "@/lib/kick";
import { track } from "@/lib/track";

export const maxDuration = 60;

/** Add tracks to an existing card. {links, preview:true} reads the links; {items, files} adds them. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = (await ctx.params).id;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.preview) {
      const links = String(b.links || "").split(/[\s,]+/).map((s) => s.trim()).filter((s) => /^https?:\/\//i.test(s));
      if (!links.length) return fail("לא מצאתי קישורים. הדביקו כתובת שמתחילה ב-https://");
      return json(await previewLinks(u.id, id, links));
    }
    const r = await appendToCard(u.id, id, Array.isArray(b.items) ? b.items : [], (Array.isArray(b.files) ? b.files : []).filter((f: any) => typeof f?.pathname === "string"));
    await track("card_append", { userId: u.id, meta: { card: id, added: r.added } });
    kick(originOf(req), r.jobId);
    return json(r);
  } catch (e: any) { return fail(e?.message || "משהו השתבש"); }
}
