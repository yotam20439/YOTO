import { after } from "next/server";
import { internalSecret, currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail, originOf } from "@/lib/http";
import { q } from "@/lib/db";
import { saveNext, kickStore, storeStats } from "@/lib/shelf-store";
import { checkNextLinks } from "@/lib/library";

export const maxDuration = 300;

/** Saves waiting library cards into our storage, one per call, then hands over to the next call. */
export async function POST(req: Request) {
  const internal = req.headers.get("x-internal") === internalSecret();
  if (!internal) {
    const u = await currentUser();
    if (!u || !isAdmin(u.email)) return fail("אין הרשאה", 403);
    const b = await req.json().catch(() => ({}));
    // admin: try again the cards that failed or didn't fit
    if (b.retry) await q("update library set store_state='pending' where not hidden and store_state in ('error','full','none')");
  }
  const origin = originOf(req);
  after(async () => {
    const more = await saveNext();
    const moreLinks = await checkNextLinks(more ? 60_000 : 200_000).catch((e) => { console.error("links check", e); return false; });
    if (more || moreLinks) kickStore(origin);
  });
  return json({ ok: true }, 202);
}

export async function GET() {
  const u = await currentUser();
  if (!u || !isAdmin(u.email)) return fail("אין הרשאה", 403);
  return json(await storeStats());
}
