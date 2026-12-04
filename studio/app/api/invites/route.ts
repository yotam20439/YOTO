import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { createInvite, myInvites, myRecordings } from "@/lib/invites";
import { overLimit } from "@/lib/limits";
import { track } from "@/lib/track";
import { q } from "@/lib/db";
import { siteUrl } from "@/lib/site";

/** My recording links and the recordings waiting for me. */
export async function GET() {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const recs = await myRecordings(u.id);
  return json({ invites: await myInvites(u.id), recordings: recs.map((r) => ({ id: r.id, title: r.title, from: r.from_name, size: Number(r.bytes || 0), at: r.created_at, pathname: r.pathname })) });
}

/** A new link to send to grandma. */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const limit = await overLimit(u, "invite_create");
  if (limit) return fail(limit, 429);
  const b = await req.json().catch(() => ({}));
  const id = await createInvite(u.id, String(b.note || ""));
  await track("invite_create", { userId: u.id });
  return json({ id, url: `${siteUrl(originOf(req))}/r/${id}` });
}

/** Stop a link from working. */
export async function DELETE(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const id = new URL(req.url).searchParams.get("id") || "";
  await q("update invites set expires_at=now() where id=$1 and user_id=$2", [id, u.id]);
  return json({ ok: true });
}
