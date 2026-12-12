import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { q } from "@/lib/db";
import { json, fail } from "@/lib/http";

/** Who has the site open right now (a page view or a ping in the last 10 minutes; tabs no longer ping every minute). Admins only. */
export async function GET() {
  const u = await currentUser();
  if (!u || !isAdmin(u.email)) return fail("not found", 404);
  const rows = await q(`select p.visitor, p.user_id, p.path, p.mobile, p.lang, p.country, extract(epoch from now() - p.ts)::int as ago, us.name, us.email
      from presence p left join users us on us.id=p.user_id
      where p.ts > now() - interval '10 minutes' order by p.ts desc limit 200`);
  // one row per person: someone with two tabs or devices is counted once, with the latest page
  const seen = new Set<string>(); const people: any[] = []; let guests = 0; const guestFrom: Record<string, number> = {};
  for (const r of rows) {
    if (!r.user_id) { guests++; if (r.country) guestFrom[r.country] = (guestFrom[r.country] || 0) + 1; continue; }
    if (seen.has(r.user_id)) continue;
    seen.add(r.user_id);
    people.push({ id: r.user_id, name: r.name, email: r.email, path: r.path, mobile: !!r.mobile, lang: r.lang, country: r.country || null, ago: Number(r.ago), me: r.user_id === u.id });
  }
  return json({ people, guests, guestFrom, at: Date.now() });
}
