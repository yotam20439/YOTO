import { NextResponse } from "next/server";
import { requireUser, json, fail } from "@/lib/http";
import { isAdmin, track } from "@/lib/track";
import { q, one } from "@/lib/db";
import { notify } from "@/lib/push";

/** Admin: posts that show at the top of everyone's "what's new" stack, optionally also as a push. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  if (b.delete) { await q("delete from posts where id=$1", [Number(b.delete) || 0]); return json({ ok: true }); }
  const title = String(b.title || "").trim().slice(0, 80), body = String(b.body || "").trim().slice(0, 400);
  const url = String(b.url || "").trim().slice(0, 300), icon = String(b.icon || "bell").slice(0, 30);
  if (!title) return fail("צריך כותרת");
  if (url && !/^(\/|https:\/\/)/.test(url)) return fail("הקישור צריך להתחיל ב-/ או ב-https://");
  const p = await one("insert into posts(title, body, icon, url) values($1,$2,$3,$4) returning id", [title, body, icon, url || null]) as { id: number };
  let sent = 0;
  if (b.push) for (const r of await q("select distinct user_id from push_subs")) sent += await notify(r.user_id, { title, body: body.slice(0, 160), url: url || "/home", tag: `post-${p.id}` }).catch(() => 0);
  await track("post_publish", { userId: u.id, meta: { id: p.id, title, push: !!b.push, sent } });
  return json({ ok: true, id: p.id, sent });
}
