import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { kickStore } from "@/lib/shelf-store";
import { currentUser } from "@/lib/auth";
import { isAdmin, track } from "@/lib/track";
import { listLibrary, publishCard, publishLinks, myLikes } from "@/lib/library";
import { cleanTheme } from "@/lib/jobs";

export const maxDuration = 60;

/** Public: the ready-made cards anyone can add to their Yoto. */
export async function GET(req: Request) {
  const text = new URL(req.url).searchParams.get("q") || "";
  const u = await currentUser().catch(() => null);
  if (!u) return fail("צריך להתחבר כדי לראות את הספרייה", 401);
  const admin = !!u && isAdmin(u.email);
  const list = await listLibrary(text, admin);
  const liked = await myLikes(u.id);
  kickStore(originOf(req));
  return json({
    me: u ? { id: u.id, admin: isAdmin(u.email) } : null,
    cards: list.map((e) => ({
      id: e.id, title: e.title, about: e.about, adds: e.adds, likes: e.likes, liked: liked.has(e.id), updated_at: e.updated_at, mine: !!u && e.owner === u.id,
      kind: e.tracks?.length ? "ready" : "links",
      youtube: (e.tracks || []).some((t) => t.kind === "youtube") || (e.links || []).some((l) => /youtu/.test(l)),
      hidden: e.hidden, links: admin ? e.links || [] : undefined,
      tracks: (e.tracks || e.preview || []).map((t) => ({ title: t.title, icon: t.icon, duration: t.duration })),
      sources: e.tracks?.length && !e.preview ? [] : (e.links || []).map((l) => { try { return new URL(l).hostname.replace(/^www\./, ""); } catch { return l; } }),
    })),
  });
}

/** Share one of my cards ({cardId}) – or, for the admin, add an entry made of links ({title, links}). */
export async function POST(req: Request) {
  const u = await requireUser();
  if (u instanceof NextResponse) return u;
  const b = await req.json().catch(() => ({}));
  try {
    if (b.cardId) {
      const id = await publishCard(u.id, String(b.cardId), String(b.about || ""));
      await track("library_share", { userId: u.id, meta: { entry: id } });
      kickStore(originOf(req));
      return json({ id });
    }
    if (!isAdmin(u.email)) return fail("אין הרשאה", 403);
    const links = String(b.links || "").split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x));
    if (!String(b.title || "").trim() || !links.length) return fail("צריך שם וקישור אחד לפחות");
    const id = await publishLinks(u.id, String(b.title).trim(), String(b.about || ""), cleanTheme(b.theme), links);
    return json({ id });
  } catch (e: any) {
    return fail(e?.message || "השיתוף נכשל");
  }
}
