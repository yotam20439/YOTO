import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin, track } from "@/lib/track";
import { q, one } from "@/lib/db";
import { notify } from "@/lib/push";
import { cleanAudience, audienceIds, audienceSize } from "@/lib/audience";

/** Admin: posts that show at the top of everyone's "what's new" stack, optionally also as a push. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  // hand-picked users come as emails
  if (b.audience && typeof b.audience.emails === "string" && b.audience.emails.trim()) {
    const emails = b.audience.emails.toLowerCase().split(/[\s,;]+/).filter(Boolean);
    b.audience.users = (await q("select id from users where lower(email) = any($1)", [emails])).map((r) => r.id);
    if (!b.audience.users.length) b.audience.users = ["-none-"];
  }
  const audience = cleanAudience(b.audience);
  if (b.preview) return json(await audienceSize(audience));
  if (b.delete) { await q("delete from posts where id=$1", [Number(b.delete) || 0]); return json({ ok: true }); }
  const title = String(b.title || "").trim().slice(0, 80), body = String(b.body || "").trim().slice(0, 400);
  const url = String(b.url || "").trim().slice(0, 300), icon = String(b.icon || "bell").slice(0, 30);
  if (!title) return fail("צריך כותרת");
  if (b.feed === false && !b.push) return fail("צריך לבחור לפחות אחד: קלף בעמוד הבית או התראה לטלפון");
  if (url && !/^(\/|https:\/\/)/.test(url)) return fail("הקישור צריך להתחיל ב-/ או ב-https://");
  const p = await one("insert into posts(title, body, icon, url, audience, in_feed) values($1,$2,$3,$4,$5,$6) returning id", [title, body, icon, url || null, audience ? JSON.stringify(audience) : null, b.feed !== false]) as { id: number };
  let sent = 0;
  const who = await audienceIds(audience);
  if (b.push && who.length) for (const r of await q("select distinct user_id from push_subs where user_id = any($1)", [who])) sent += await notify(r.user_id, { title, body: body.slice(0, 160), url: url || "/home", tag: `post-${p.id}` }).catch(() => 0);
  await track("post_publish", { userId: u.id, meta: { id: p.id, title, push: !!b.push, sent, audience, reach: who.length } });
  return json({ ok: true, id: p.id, sent });
}
