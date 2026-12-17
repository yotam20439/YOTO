import { NextResponse } from "next/server";
import { requireUser, json, fail, originOf } from "@/lib/http";
import { kickStore } from "@/lib/shelf-store";
import { currentUser } from "@/lib/auth";
import { isAdmin, isLibrarian, track } from "@/lib/track";
import { listLibrary, publishCard, publishLinks, myLikes, isPending, REVIEW, hasPreview } from "@/lib/library";
import { cleanTheme } from "@/lib/jobs";
import { guessAges, isAge } from "@/lib/ages";
import { guessTags, isTag } from "@/lib/tags";
import { overLimit } from "@/lib/limits";
import { one } from "@/lib/db";
import { hideHebrew, isHebrewContent } from "@/lib/region";
import { partnerForTitle } from "@/lib/partners";

/** Where a card's audio comes from, for "from:" on the card: the creator we work with, or the site its tracks and links come from. */
// podcast hosts, analytics redirects and storage name nobody: they aren't where the content is from
const NOT_A_SOURCE = /(^|\.)(megaphone\.fm|art19\.com|libsyn\.com|podtrac\.com|pdst\.fm|chtbl\.com|chrt\.fm|podscribe\.com|anchor\.fm|spotify\.com|buzzsprout\.com|simplecast\.com|omny\.fm|omnycontent\.com|acast\.com|podbean\.com|transistor\.fm|captivate\.fm|soundcloud\.com|sndcdn\.com|cloudfront\.net|amazonaws\.com|r2\.dev|r2\.cloudflarestorage\.com|vercel-storage\.com|vercel\.app|yotoplay\.com|yoto\.io|myostudio\.net|googleusercontent\.com|youtube\.com|youtu\.be|archive\.org|feedburner\.com|rss\.com|podcasts\.apple\.com)$/;
const baseDomain = (h: string) => { const p = h.split("."); return p.length > 2 && /^(co|org|ac|gov|net)$/.test(p[p.length - 2]) ? p.slice(-3).join(".") : p.slice(-2).join("."); };
function creatorOf(e: any): { name: string; partner?: string } | null {
  const p = partnerForTitle(e.title);
  if (p) return { name: p.name, partner: p.slug };
  const hosts = new Set<string>();
  for (const u of [...(e.links || []), ...(e.tracks || []).map((t: any) => t.url).filter(Boolean)]) {
    let h = "";
    try { h = new URL(String(u)).hostname.toLowerCase(); } catch {}
    if (!h || !h.includes(".") || NOT_A_SOURCE.test(h)) continue;
    hosts.add(baseDomain(h));
    if (hosts.size >= 2) break;
  }
  return hosts.size ? { name: [...hosts].join(" · ") } : null;
}

export const maxDuration = 60;

/** Public: the ready-made cards anyone can add to their Yoto. */
export async function GET(req: Request) {
  const text = new URL(req.url).searchParams.get("q") || "";
  // anyone may look: a visitor sees the shelf before signing up (adding a card still needs an account and Yoto)
  const u = await currentUser().catch(() => null);
  const admin = !!u && isLibrarian(u.email);
  // once, on the admin's next library visit (asked for on 2 Dec): hidden cards go
  let purged = 0;
  if (u && isAdmin(u.email) && (await one("insert into kv(k,v) values('purge_hidden_2dec',1) on conflict (k) do nothing returning v"))) {
    const { purgeHidden } = await import("@/lib/library");
    purged = await purgeHidden();
  }
  const all = await listLibrary(text, admin, u?.id || "");
  // from abroad, in English: only cards in the visitor's language (the admin still sees everything)
  const asAbroad = admin && new URL(req.url).searchParams.get("abroad") === "1";
  const foreign = asAbroad || (!admin && (await hideHebrew()));
  const list = foreign ? all.filter((e) => !isHebrewContent(e as any)) : all;
  // the five newest cards on the shelf get a "new" badge
  // "new" badge: the 5 newest cards, for a week from when they were added. Someone who just signed up gets the same week
  // from their sign-up, so a new user sees the latest five as new even if they were added a while ago.
  const joined = u ? +new Date((await one("select created_at from users where id=$1", [u.id]))?.created_at || 0) : Date.now();
  const fresh = new Set([...list].filter((e) => !e.hidden).sort((a, b) => +new Date(b.created_at || 0) - +new Date(a.created_at || 0)).slice(0, 5)
    .filter((e) => Date.now() - Math.max(+new Date(e.created_at || 0), joined) < 7 * 864e5).map((e) => e.id));
  const liked = u ? await myLikes(u.id) : new Set<string>();
  kickStore(originOf(req));
  const kid = u ? (await one("select kid_age from users where id=$1", [u.id]))?.kid_age : null;
  const agesOf = (e: any): string[] => {
    const set = Array.isArray(e.ages) ? e.ages.filter(isAge) : null;
    return set ?? guessAges([e.title, e.about, ...(e.tracks || e.preview || []).slice(0, 12).map((t: any) => t.title), ...(e.links || [])].join(" ").replace(/%[0-9a-f]{2}/gi, (m: string) => { try { return decodeURIComponent(m); } catch { return m; } }));
  };
  const tagsOf = (e: any): string[] => {
    const set = Array.isArray(e.tags) ? e.tags.filter(isTag) : null;
    return set ?? guessTags([e.title, e.about, ...(e.tracks || e.preview || []).slice(0, 12).map((t: any) => t.title)].join(" "), e.title);
  };
  return json({
    purged, foreign,
    me: u ? { id: u.id, admin: isLibrarian(u.email), kidAge: isAge(kid) ? kid : null } : null,
    cards: list.map((e) => ({
      id: e.id, title: e.title, about: e.about, adds: e.adds, likes: e.likes, liked: liked.has(e.id), updated_at: e.updated_at, mine: !!u && e.owner === u.id,
      kind: e.tracks?.length || (e.hasStored && !e.links?.length) ? "ready" : "links",
      youtube: (e.tracks || []).some((t) => t.kind === "youtube") || (e.links || []).some((l) => /youtu/.test(l)),
      hidden: e.hidden, pending: e.hidden && e.hiddenBy === REVIEW && (admin || (!!u && e.owner === u.id)), canShow: e.hidden && e.hiddenBy === "hide" && (admin || (!!u && e.owner === u.id)), links: admin ? e.links || [] : undefined,
      ages: agesOf(e), agesSet: Array.isArray((e as any).ages), tags: tagsOf(e), tagsSet: Array.isArray((e as any).tags), original: !!e.original, pick: !!e.pick, fresh: fresh.has(e.id), reports: admin ? e.reports || 0 : undefined,
      // a podcast card made of links has no tracks of its own: its preview is the feed's first episode
      preview: !!u && hasPreview(e),
      creator: creatorOf(e),
      // a feed's teasers for paid episodes aren't shown (and start unticked when the card is made)
      tracks: (e.tracks || e.preview || []).filter((t) => e.tracks?.length || !/^\s*premium preview\b/i.test(t.title || "")).map((t) => ({ title: t.title, icon: t.icon, duration: t.duration })),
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
      const limit = await overLimit(u, "library_share");
      if (limit) return fail(limit, 429);
      const id = await publishCard(u.id, String(b.cardId), String(b.about || ""), b.own === true);
      await track("library_share", { userId: u.id, meta: { entry: id, own: b.own === true || undefined } });
      // their own recordings or files: the admin takes a quick listen that nothing personal slipped in
      if (b.own === true) {
        await (await import("@/lib/push")).notifyAdmins({ title: "🎙️ תוכן מקורי שותף בספרייה", body: `${u.name} שיתף/ה כרטיס עם הקלטות או קבצים משלו/ה. כדאי להאזין ולוודא שאין בו פרטים אישיים.`, url: `/library#${id}` }).catch(() => {});
      }
      // cards brought in from the Yoto app: we don't know where their audio came from, so the admin takes a look
      if (await (await import("@/lib/yoto-import")).isImported(String(b.cardId))) {
        await (await import("@/lib/push")).notifyAdmins({ title: "📥 כרטיס מיובא מ-Yoto שותף בספרייה", body: `${u.name} שיתף/ה כרטיס שיובא מאפליקציית Yoto. כדאי לוודא שמותר להפיץ את התוכן.`, url: `/library#${id}` }).catch(() => {});
      }
      kickStore(originOf(req));
      return json({ id, pending: await isPending(id) });
    }
    if (!isLibrarian(u.email)) return fail("אין הרשאה", 403);
    const links = String(b.links || "").split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x));
    if (!String(b.title || "").trim() || !links.length) return fail("צריך שם וקישור אחד לפחות");
    const id = await publishLinks(u.id, String(b.title).trim(), String(b.about || ""), cleanTheme(b.theme), links);
    return json({ id });
  } catch (e: any) {
    return fail(e?.message || "השיתוף נכשל");
  }
}
