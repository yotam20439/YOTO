import { autoThemes } from "./variety";
import { safeFetch } from "./netguard";
import { createHash } from "crypto";
import { q, one, newId } from "./db";
import * as yoto from "./yoto";
import { resolveSource } from "./sources";
import { coverPng, chooseIcons, ICON_NAMES } from "./art";
import { createJob } from "./jobs";
import { isYouTube } from "./sources";
import { ownerCard, storedOf, forget } from "./shelf-store";
import { isLibrarian } from "./track";

/** A card the admin hid with the hide button stays fully usable for the admin; everyone else no longer sees it. */
async function adminSees(userId: string) {
  const u = await one("select email from users where id=$1", [userId]);
  return isLibrarian(u?.email);
}
/** The SQL condition for a card the given person can use. */
export const usableBy = (admin: boolean) => (admin ? "(not hidden or hidden_by in ('hide','review'))" : "not hidden");
/** hidden_by for a card someone shared that waits for the admin's approval before anyone else sees it. */
export const REVIEW = "review";

export type LibTrack = { title: string; url: string; kind: string; icon: string | null; duration: number };
export type LibEntry = { id: string; title: string; about: string; theme: string | null; tracks: LibTrack[] | null; links: string[] | null; preview: { title: string; icon: string | null; duration: number }[] | null; adds: number; likes: number; owner: string; updated_at: number; hidden: boolean; created_at?: string; ages?: string[] | null; tags?: string[] | null; pick?: boolean; original?: boolean; hasStored?: boolean; reports?: number; hiddenBy?: string | null };

/** YouTube content can't go on the shelf: YouTube's terms forbid downloading and redistributing it. */
export const isYtUrl = (u: string) => /(^|\/\/|\.)(youtube\.com|youtu\.be|music\.youtube\.com)\b/i.test(String(u || ""));
export const isYtEntry = (r: { tracks?: any; links?: any }) => {
  const p = (v: any) => (v == null ? [] : typeof v === "string" ? JSON.parse(v) : v) as any[];
  return p(r.tracks).some((t) => t?.kind === "youtube" || isYtUrl(t?.url)) || p(r.links).some((l) => isYtUrl(l));
};
const NO_YT = "כרטיסים מיוטיוב לא נכנסים לספרייה: התנאים של יוטיוב אוסרים להוריד ולהפיץ את התוכן. את הכרטיס עצמו אפשר להמשיך לשמוע אצלכם.";

const parse = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
const row = (r: any): LibEntry => ({ id: r.id, title: r.title, about: r.about || "", theme: r.theme, tracks: parse(r.tracks), links: parse(r.links), preview: parse(r.preview), hidden: !!r.hidden, adds: Number(r.adds || 0), likes: Number(r.likes || 0), owner: r.owner, updated_at: Number(r.updated_at || 0), ages: parse(r.ages), tags: parse(r.tags), pick: !!r.pick, original: !!r.original, hasStored: !!r.has_stored, reports: Number(r.reports || 0), hiddenBy: r.hidden_by || null,
  // needed for the "new" badge (the five newest cards): without it the badge went to arbitrary cards, or none
  created_at: r.created_at ? new Date(r.created_at).toISOString() : undefined });

export async function drawCover(title: string, theme: string | null, icons: string[], titles: string[], photo: Buffer | null = null, art: Buffer | null = null) {
  const png = await coverPng(title, "", chooseIcons(titles.length ? titles : [title], title), title, { theme: theme || undefined, iconRefs: icons.filter(Boolean), photo, art });
  return png.toString("base64");
}

/** What of a card can be shared: every track must come from a public source (no uploaded files). */
export async function shareInfo(userId: string, cardId: string) {
  const card = await one("select * from cards where id=$1 and user_id=$2", [cardId, userId]);
  if (!card) return null;
  const items = await q("select title, url, kind, icon, duration from items where job_id=$1 and card_idx=$2 and included and status='ready' order by pos", [card.job_id, card.idx]);
  const private_ = items.filter((i) => String(i.url).startsWith("blob:")).length;
  const youtube = items.filter((i) => i.kind === "youtube" || isYtUrl(i.url)).length;
  const entry = await one("select id, hidden, hidden_by, review_reason from library where source_card=$1", [cardId]);
  // a mix is the family's own collection of tracks from their cards: it stays private
  const mix = !!(await one("select 1 from jobs where id=$1 and mix", [card.job_id]));
  // files from the device and recordings can be shared too, but only when the user confirms they're theirs to share (publishCard's own)
  // a copy of a card someone shared with the user is their content, not the user's: it isn't published to the library
  const fromShared = !!card.shared_from || !!card.no_library;
  return { card, items, mix, fromShared, shareable: !mix && !fromShared && card.status === "done" && items.length > 0 && youtube === 0, privateCount: private_, youtubeCount: youtube, shared: entry && !entry.hidden ? entry.id : null, pending: entry?.hidden && entry.hidden_by === REVIEW ? entry.id : null,
    rejected: entry?.hidden && entry.hidden_by === "rejected" ? { why: (entry.review_reason as string) || "" } : null };
}

/** Publishes (or refreshes) a snapshot of one of the user's cards. Uploaded files and personal photos are never shared. */
export async function publishCard(userId: string, cardId: string, about = "", own = false) {
  const info = await shareInfo(userId, cardId);
  if (!info) throw new Error("הכרטיס לא נמצא");
  if (info.youtubeCount) throw new Error(NO_YT);
  if (info.mix) throw new Error("מיקסים נשארים פרטיים ולא נכנסים לספרייה");
  { const { isBlockedUrl, isBlockedName, BlockedError } = await import("./blocked");
    if (isBlockedName(info.card.title) || info.items.some((i: any) => isBlockedUrl(i.url) || isBlockedName(i.title))) throw new BlockedError(); }
  if (!info.shareable) throw new Error("אפשר לשתף רק כרטיס שכבר נוצר");
  if (info.privateCount && !own) throw new Error("בכרטיס יש הקלטות או קבצים מהמכשיר: כדי לשתף אותם צריך לאשר שהם שלכם ושאין בהם פרטים אישיים.");
  const { card, items } = info;
  // the audio of uploads is copied for the library from the creator's Yoto card: their storage path is never kept here
  const tracks: LibTrack[] = items.map((i) => ({ title: i.title, url: String(i.url).startsWith("blob:") ? "own:" : i.url, kind: i.kind, icon: i.icon, duration: Number(i.duration || 0) }));
  const prev = await one("select id, hidden, art from library where source_card=$1", [cardId]);
  // podcast cards are on the podcast-picture cover in the library (the picture is the show's own, from its public feed):
  // a card set to it, or a library card that already has it, keeps it when shared again
  const pa = await import("./podcast-art");
  let art = await pa.cardArt(card);
  if (!art && prev?.art && !card.photo) art = await pa.artBytes(prev.art);
  const theme = art ? "podcast" : card.theme || (card.photo ? null : (await autoThemes(userId, [card.title]))[0]);
  const cover = await drawCover(card.title, theme, tracks.map((t) => t.icon || ""), tracks.map((t) => t.title), null, art);
  const id = prev?.id || newId("l_");
  // a card shared by anyone but the library's managers waits for the admin's approval before others see it;
  // an update of a card already approved and shown stays in the library
  const owner = await one("select email from users where id=$1", [userId]);
  const review = !isLibrarian(owner?.email) && (!prev || !!prev.hidden);
  await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, source_card, hidden, hidden_by, updated_at)
           values($1,$2,$3,$4,$5,$6,$7,null,$8,$10,$11,$9)
           on conflict (id) do update set title=$3, about=$4, theme=$5, cover_png=$6, tracks=$7, hidden=$10, hidden_by=$11, updated_at=$9,
             store_state=case when library.store_state='saving' then library.store_state else 'pending' end`,
    [id, userId, card.title, about.slice(0, 200), theme, cover, JSON.stringify(tracks), cardId, Date.now(), review, review ? REVIEW : null]);
  if (review) {
    const who = (await one("select name from users where id=$1", [userId]))?.name || "מישהו";
    await (await import("./push")).notifyAdmins({ title: "⏳ כרטיס חדש מחכה לאישור", body: `${who} שיתף/ה את "${card.title}" בספרייה. הכרטיס יופיע לכולם רק אחרי שתאשר אותו.`, url: `/library#${id}` }).catch(() => {});
  }
  return id;
}

/** Whether a library card can play a short taste before adding it (see /api/library/[id]/preview). */
export function hasPreview(e: { tracks?: { url?: string }[] | null; links?: string[] | null; hasStored?: boolean }) {
  const t0 = e.tracks?.[0]?.url;
  return !!e.hasStored || !!(t0 && /^https?:\/\//.test(t0) && !/youtu/.test(t0))
    || (!e.tracks?.length && (e.links || []).some((l) => /^https?:\/\//.test(l) && !/youtu/.test(l)));
}

/** Is this library card waiting for the admin's approval? */
export async function isPending(entryId: string) {
  return !!(await one("select 1 from library where id=$1 and hidden and hidden_by=$2", [entryId, REVIEW]));
}

/** The admin approves a shared card (it goes into the library) or turns it down (it stays out). The owner hears either way. */
export async function reviewEntry(adminId: string, entryId: string, approve: boolean, reason?: string | null, note?: string | null) {
  const e = await one("select id, title, owner from library where id=$1 and hidden and hidden_by=$2", [entryId, REVIEW]);
  if (!e) return false;
  if (approve) await q("update library set hidden=false, hidden_by=null, review_reason=null, updated_at=$2 where id=$1", [entryId, Date.now()]);
  const why = approve ? "" : (await import("./review-reasons")).reasonText(reason, note);
  if (!approve) await q("update library set hidden_by='rejected', review_reason=$2 where id=$1", [entryId, why || null]);
  const { notify } = await import("./push");
  // on the site too (the notice on the home page until "got it"), for anyone who doesn't get pushes
  await q("insert into user_msgs(user_id, kind, text, entry_id, entry_title) values($1,'note',$2,$3,$4)", [e.owner, approve
    ? `🎉 הכרטיס "${e.title}" אושר ונכנס לספרייה. כל אחד יכול עכשיו להוסיף אותו ל-Yoto שלו.`
    : `הכרטיס "${e.title}" לא אושר לספרייה${why ? `, כי ${why.replace(/[.\s]+$/, "")}` : ""}. אצלכם הוא ממשיך לעבוד כרגיל.`, entryId, e.title]).catch(() => {});
  await notify(e.owner, approve
    ? { title: "🎉 הכרטיס שלך אושר!", body: `"${e.title}" נכנס לספרייה, וכל אחד יכול עכשיו להוסיף אותו ל-Yoto שלו.`, url: `/c/${entryId}`, tag: `review-${entryId}` }
    : { title: "הכרטיס לא נכנס לספרייה", body: `"${e.title}" לא אושר לספרייה${why ? `, כי ${why.replace(/[.\s]+$/, "")}` : ""}. הוא נשאר אצלכם וממשיך לעבוד כרגיל.`, url: "/home", tag: `review-${entryId}` }).catch(() => {});
  const { track } = await import("./track");
  await track(approve ? "library_approve" : "library_reject", { userId: adminId, meta: { entry: entryId, title: e.title, ...(approve ? {} : { reason: reason || null, why: why || null }) } }).catch(() => {});
  return true;
}

/** An entry made from links (for cards made outside the site): adding it runs the normal flow with a review step. */
export async function publishLinks(userId: string, title: string, about: string, theme: string | null, links: string[]) {
  links = links.filter((l) => !isYtUrl(l));
  if (!links.length) throw new Error(NO_YT);
  const id = newId("l_");
  theme = theme || (await autoThemes(userId, [title]))[0];
  const cover = await drawCover(title, theme, [], [title, about]);
  await q("insert into library(id, owner, title, about, theme, cover_png, tracks, links, updated_at) values($1,$2,$3,$4,$5,$6,null,$7,$8)",
    [id, userId, title.slice(0, 80), about.slice(0, 200), theme, cover, JSON.stringify(links.slice(0, 20)), Date.now()]);
  return id;
}

export async function listLibrary(text = "", withHidden = false, ownerId = ""): Promise<LibEntry[]> {
  // everyone sees the shown cards; an owner also sees the cards they hid themselves, the admin sees all
  const rows = await q(`select id, owner, title, about, theme, tracks, links, preview, adds, likes, updated_at, hidden, hidden_by, created_at, ages, tags, pick, original, (stored is not null and stored::text <> '[]') as has_stored, (select count(*)::int from library_reports r where r.entry_id=library.id) as reports from library ${withHidden ? "" : "where not hidden or (owner=$1 and hidden_by in ('hide','review'))"} order by hidden desc, likes desc, adds desc, created_at desc limit 300`, withHidden ? [] : [ownerId]);
  const all = rows.map(row);
  // every word must appear somewhere: the name, the description, a track, or a source site (any case, any order)
  const words = text.toLowerCase().split(/\s+/).map((w) => w.replace(/^["'׳״]+|["'׳״]+$/g, "")).filter(Boolean);
  if (!words.length) return all;
  const { TAGS } = await import("./tags");
  const hay = (e: LibEntry) => [e.title, e.about, ...(e.tracks || e.preview || []).map((x) => x.title), ...(e.links || []).map((l) => { try { return new URL(l).hostname; } catch { return ""; } }),
    ...TAGS.filter((t) => (e.tags || []).includes(t.id)).map((t) => t.label)].join(" ").toLowerCase();
  return all.filter((e) => { const h = hay(e); return words.every((w) => h.includes(w)); });
}

/** ❤️ on a library card: one per person; returns the new count. */
export async function setLike(entryId: string, userId: string, on: boolean) {
  if (!(await one(`select 1 from library where id=$1 and ${usableBy(await adminSees(userId))}`, [entryId]))) throw new Error("הכרטיס כבר לא בספרייה");
  if (on) await q("insert into library_likes(entry_id, user_id) values($1,$2) on conflict do nothing", [entryId, userId]);
  else await q("delete from library_likes where entry_id=$1 and user_id=$2", [entryId, userId]);
  const r = await one("update library set likes=(select count(*) from library_likes where entry_id=$1) where id=$1 returning likes", [entryId]);
  return Number(r?.likes || 0);
}
export async function myLikes(userId: string) {
  return new Set((await q("select entry_id from library_likes where user_id=$1", [userId])).map((r) => r.entry_id as string));
}

/**
 * Hides a card from the library, or shows it again (its owner, or the admin). Hiding keeps everything
 * (hearts, stored audio, ages and topics), so it comes back as it was. Only a card hidden this way can be shown again:
 * one hidden after reports, by a block or at the rights holders' request stays hidden.
 */
export async function setHidden(entryId: string, userId: string, admin: boolean, hide: boolean) {
  const e = await one("select owner, hidden, hidden_by from library where id=$1", [entryId]);
  if (!e) return false;
  if (e.owner !== userId && !admin) return false;
  if (hide) { if (!e.hidden) await q("update library set hidden=true, hidden_by='hide' where id=$1", [entryId]); return true; }
  if (e.hidden && e.hidden_by !== "hide") return false;
  await q("update library set hidden=false, hidden_by=null where id=$1", [entryId]);
  return true;
}

/**
 * Adds a library card to the user's own Yoto: a snapshot goes straight to processing (no questions asked),
 * a links entry starts the usual flow with a review step. Returns the new job id.
 */
export async function addToUser(entryId: string, userId: string, only?: number[]): Promise<{ jobId: string; review: boolean }> {
  const keep = only?.length ? new Set(only.map(Number)) : null;
  const r = await one(`select * from library where id=$1 and ${usableBy(await adminSees(userId))}`, [entryId]);
  if (!r) throw new Error("הכרטיס כבר לא בספרייה");
  const e = row(r);
  { const { isBlockedUrl, isBlockedName, BlockedError } = await import("./blocked");
    if (isBlockedName(e.title) || (e.links || []).some(isBlockedUrl) || (e.tracks || []).some((t: any) => isBlockedUrl(t.url))) throw new BlockedError(); }
  await q("update library set adds=adds+1 where id=$1", [entryId]);
  // a series: a card that follows the series' own feed, so each new episode arrives by itself
  if (r.series_id) { const { seriesJob } = await import("./studio"); return { jobId: await seriesJob(r.series_id, userId, keep), review: false }; }
  // Best: our own saved copy of the audio (Vercel Blob)
  const saved = await fromStored(r, e, userId, keep).catch((err) => { console.error("from stored", err); return null; });
  if (saved) return { jobId: saved, review: false };
  // Next: copy the audio straight from the creator's own card in Yoto — nothing is fetched from the source again
  const copied = await copyFromOwner(r, e, userId, keep).catch((err) => { console.error("copy from owner", err); return null; });
  if (copied) return { jobId: copied, review: false };
  // tracks of a card brought in from Yoto live only in its creator's Yoto account: with no copy and no creator connection there's nothing to fetch
  if (e.tracks?.some((t) => String(t.url).startsWith("yoto:#") || String(t.url) === "own:")) throw new Error("הכרטיס הזה זמנית לא זמין להוספה. נסו שוב מאוחר יותר.");
  if (!e.tracks?.length) {
    const jobId = await createJob(userId, e.links || [], e.title);
    await q("update jobs set lib=$2 where id=$1", [jobId, entryId]);
    return { jobId, review: true };
  }
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, e.title]);
  const sid = newId("s_");
  // a podcast whose creator is on the site: the card follows the podcast's feed, so new episodes reach it by themselves
  const partner = (await import("./partners")).partnerByEntry(entryId);
  if (partner?.feed) await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, partner.feed, `פודקאסט: ${partner.name}`]);
  else await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, `library:${entryId}`, `מהספרייה: ${e.title}`]);
  for (const [i, t] of e.tracks.entries()) {
    if (keep && !keep.has(i)) continue;
    const yt = t.kind === "youtube" || isYouTube(t.url);
    const icon = t.icon && (t.icon.startsWith("y:") || ICON_NAMES.includes(t.icon)) ? t.icon : null;
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon)
             values($1,$2,$3,$4,0,$5,$6,$7,$8,true,$9,$10)`,
      [newId("i_"), jobId, sid, i + 1, t.title, t.url, yt ? "youtube" : "online", t.duration || 0, yt ? "waiting_helper" : "pending", icon]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme,photo,exact_cover,follow,follow_checked) values($1,$2,$3,0,$4,$5,$6,true,$7,$8)",
    [newId("c_"), jobId, userId, e.title, e.theme, r.cover_png, !!partner?.feed, partner?.feed ? Date.now() : 0]);
  return { jobId, review: false };
}

/** A ready job + card for a library entry, with one track per given url (icons by position, the entry's cover). */
async function snapshotJob(r: any, e: LibEntry, userId: string, list: { url: string; title?: string; duration?: number }[], keep: Set<number> | null = null) {
  const names = e.tracks?.length ? e.tracks : e.preview || [];
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, e.title]);
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, `library:${e.id}`, `מהספרייה: ${e.title}`]);
  let pos = 0;
  for (const [i, t] of list.entries()) {
    if (keep && !keep.has(i)) continue;
    const ic = (names[i] as any)?.icon as string | null | undefined;
    const icon = ic && (ic.startsWith("y:") || ic.startsWith("p:") || ICON_NAMES.includes(ic)) ? ic : null;
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon)
             values($1,$2,$3,$4,0,$5,$6,'online',$7,true,'pending',$8)`,
      [newId("i_"), jobId, sid, ++pos, (names[i] as any)?.title || t.title || `רצועה ${i + 1}`, t.url, Math.round(t.duration || 0), icon]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme,photo,exact_cover) values($1,$2,$3,0,$4,$5,$6,true)", [newId("c_"), jobId, userId, e.title, e.theme, r.cover_png]);
  return jobId;
}

async function fromStored(r: any, e: LibEntry, userId: string, keep: Set<number> | null = null): Promise<string | null> {
  const st = storedOf(r);
  if (r.store_state !== "saved" || !st.length) return null;
  return snapshotJob(r, e, userId, st.map((s) => ({ url: `libblob:${s.path}`, title: s.title, duration: s.duration })), keep);
}

async function copyFromOwner(r: any, e: LibEntry, userId: string, keep: Set<number> | null = null): Promise<string | null> {
  const cardId = await ownerCard(r);
  if (!cardId || !(await yoto.isConnected(r.owner))) return null;
  const tracks = await yoto.playableTracks(r.owner, cardId);
  if (!tracks.length || tracks.some((t) => !/^https?:\/\//.test(t.url))) return null;
  // the signed URL expires, so each item points at the creator's card and the upload step asks Yoto for a fresh one
  return snapshotJob(r, e, userId, tracks.map((t, i) => ({ url: `yotocopy:${r.owner}:${cardId}:${i}`, title: t.title, duration: t.duration })), keep);
}

export async function libraryCover(id: string, admin = false) {
  // a hidden card's cover isn't served either (for example content removed at its owner's request), except to the admin for cards they hid
  return (await one(`select cover_png from library where id=$1 and ${usableBy(admin)}`, [id]))?.cover_png as string | undefined;
}

/**
 * Cards made from links are checked once, in the background: if their links give no audio (a catalogue page,
 * a site that blocks us), the card comes off the shelf so nobody gets an empty card, and the admin hears about it.
 * Returns whether more cards are waiting to be checked.
 */
export async function checkNextLinks(budgetMs = 200_000): Promise<boolean> {
  const t0 = Date.now();
  for (;;) {
    const r = await one(`update library set links_checked=$1 where id = (select id from library where not hidden and tracks is null and yoto_card is null
        and links is not null and coalesce(links_checked,0)=0 order by created_at limit 1) returning id, title, links`, [Date.now()]);
    if (!r) return false;
    const links: string[] = parse(r.links) || [];
    let found = 0, why = "";
    const eps: { title: string; icon: null; duration: number }[] = [];
    for (const l of links) {
      try {
        const res = await resolveSource(l);
        if (res.kind === "youtube") found++;
        else {
          found += res.items.length; if (!res.items.length) why = res.note || "לא נמצאו קבצי שמע";
          for (const it of res.items) if (eps.length < 30) eps.push({ title: String(it.title || "").slice(0, 120), icon: null, duration: Math.round(Number(it.duration) || 0) });
        }
      } catch (e: any) { why = String(e?.message || e); }
      if (found) break;
    }
    if (!found) {
      await q("update library set hidden=true, hidden_by=null, links_error=$2 where id=$1", [r.id, (why || "לא נמצאו קבצי שמע").slice(0, 300)]);
      const { notifyAdmins } = await import("./push");
      await notifyAdmins({ title: "📚 כרטיס ירד מהספרייה", body: `"${r.title}": הקישור לא נתן קבצי שמע (${why.slice(0, 80)})`, url: "/library", tag: `links-${r.id}` });
    } else {
      // links-only cards get their cover drawn again from the name and the episodes (so it has pictures), and keep
      // the episode list to show on the card's page, which otherwise has no tracks to list
      const e = await one("select title, theme, art from library where id=$1", [r.id]);
      const titles = eps.map((x) => x.title).filter(Boolean);
      // a card on the podcast-picture cover keeps it
      const art = e?.theme === "podcast" ? await (await import("./podcast-art")).artBytes(e.art).catch(() => null) : null;
      const cover = e ? await drawCover(e.title, e.theme, [], titles.length ? titles : [e.title], null, art).catch(() => null) : null;
      await q("update library set links_error=null, cover_png=coalesce($2, cover_png), preview=coalesce($4::jsonb, preview), updated_at=$3 where id=$1",
        [r.id, cover, Date.now(), eps.length ? JSON.stringify(eps) : null]);
    }
    if (Date.now() - t0 > budgetMs) return true;
  }
}

export async function setLinks(entryId: string, links: string[], title?: string, about?: string) {
  const clean = links.map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x) && !isYtUrl(x)).slice(0, 20);
  await q("update library set links=$2, hidden=$3, title=coalesce($4,title), about=coalesce($5,about), updated_at=$6, links_checked=0, links_error=null where id=$1",
    [entryId, JSON.stringify(clean), clean.length === 0, title?.trim() || null, about ?? null, Date.now()]);
}

/* ---------- presets: a card added from links keeps its creator's cover and icons ---------- */

const norm = (t: string) => String(t || "").toLowerCase().replace(/\.(mp3|m4a|wav|ogg)$/i, "").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
const words = (t: string) => new Set(norm(t).split(" ").filter((w) => w.length > 1 && !/^\d+$/.test(w)));

/** After review: if the user kept it as one card, it gets the original cover; tracks get the original icons by name. */
export async function applyPreset(jobId: string, entryId: string) {
  const r = await one("select title, cover_png, theme, preview from library where id=$1", [entryId]);
  if (!r) return;
  const preview: { title: string; icon: string | null }[] = parse(r.preview) || [];
  const cards = await q("select id from cards where job_id=$1", [jobId]);
  if (cards.length === 1 && r.cover_png) await q("update cards set photo=$2, exact_cover=true, theme=coalesce(theme,$3), title=$4 where id=$1", [cards[0].id, r.cover_png, r.theme, r.title]);
  if (!preview.length) return;
  const items = await q("select id, title from items where job_id=$1 and included", [jobId]);
  for (const it of items) {
    const n = norm(it.title), w = words(it.title);
    let best: string | null = null, bestScore = 0;
    for (const p of preview) {
      if (!p.icon) continue;
      const pn = norm(p.title);
      let sc = pn === n ? 10 : pn && (n.includes(pn) || pn.includes(n)) ? 5 : 0;
      if (!sc) { const pw = words(p.title); let k = 0; for (const x of w) if (pw.has(x)) k++; sc = k / Math.max(1, Math.min(w.size, pw.size)) >= 0.6 ? 3 : 0; }
      if (sc > bestScore) { bestScore = sc; best = p.icon; }
    }
    if (best) await q("update items set icon=$2 where id=$1", [it.id, best]);
  }
}

/* ---------- import: everything the admin already made, straight from their Yoto ---------- */

export async function grab(url: string, ms = 12000): Promise<Buffer | null> {
  try { const r = await safeFetch(url, { signal: AbortSignal.timeout(ms) }); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; } catch { return null; }
}
export async function storeIcon(png: Buffer) {
  const id = createHash("sha1").update(png).digest("hex").slice(0, 24);
  await q("insert into icon_png(id, png) values($1,$2) on conflict (id) do nothing", [id, png.toString("base64")]);
  return `p:${id}`;
}
async function pool<T, R>(xs: T[], n: number, f: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(xs.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, xs.length) }, async () => { while (i < xs.length) { const k = i++; out[k] = await f(xs[k]); } }));
  return out;
}

/** What a link is about, in words we can compare with track names. */
async function describeLink(url: string): Promise<{ title: string; texts: string[] }> {
  if (/youtu\.?be/i.test(url)) {
    const u = new URL(url);
    const list = u.searchParams.get("list");
    const target = list && !list.startsWith("RD") && !u.searchParams.get("v") ? `https://www.youtube.com/playlist?list=${list}` : url.replace(/[?&]list=RD[^&]*/, "").replace(/&start_radio=1/, "");
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(target)}`, { signal: AbortSignal.timeout(8000) });
      if (r.ok) { const d = await r.json(); return { title: d.title || "", texts: [d.title || "", d.author_name || ""] }; }
    } catch {}
    return { title: list && !list.startsWith("RD") ? "פלייליסט מיוטיוב" : "שירים מיוטיוב", texts: [] };
  }
  try {
    const r = await resolveSource(url);
    if (r.kind === "online") return { title: r.label, texts: [r.label, ...r.items.map((x) => x.title)] };
    return { title: r.label, texts: [r.label] };
  } catch { return { title: "", texts: [] }; }
}

export type ImportReport = { snapshots: number; fromYoto: { title: string; links: number }[]; extraLinks: number; errors: string[] };

/**
 * Puts everything the user already made on the shelf:
 * cards made on the site become full snapshots; cards made elsewhere (e.g. on the computer) are read from Yoto
 * with their cover, icons and track names, and matched to the source links by comparing track names.
 * Links that match no card become entries of their own. Cards with no matching link stay hidden until given one.
 */
export async function importFromYoto(userId: string, links: string[]): Promise<ImportReport> {
  const report: ImportReport = { snapshots: 0, fromYoto: [], extraLinks: 0, errors: [] };
  const site = await q("select id, yoto_card_id, job_id from cards where user_id=$1 and status='done'", [userId]);
  const siteYoto = new Set(site.map((c) => c.yoto_card_id).filter(Boolean));
  const used = new Set<string>();
  for (const c of site) {
    for (const s of await q("select url from sources where job_id=$1", [c.job_id])) used.add(String(s.url).trim());
    const info = await shareInfo(userId, c.id).catch(() => null);
    if (info?.shareable) { try { await publishCard(userId, c.id); report.snapshots++; } catch (e: any) { report.errors.push(e.message); } }
  }

  const mine = (await yoto.listMine(userId)).filter((c) => !siteYoto.has(c.cardId));
  const mineIcons = await yoto.myIcons(userId);
  const pub = new Map((await q("select media_id, url from yoto_icons")).map((r) => [r.url, r.media_id]));
  const iconCache = new Map<string, string | null>();
  const iconRef = async (raw: string | undefined): Promise<string | null> => {
    if (!raw) return null;
    if (iconCache.has(raw)) return iconCache.get(raw)!;
    let ref: string | null = null;
    const id = raw.startsWith("yoto:#") ? raw.slice(6) : null;
    const pubId = (await one("select media_id from yoto_icons where media_id=$1", [id || ""]).catch(() => null))?.media_id || pub.get(raw);
    if (pubId) ref = `y:${pubId}`;
    else {
      const url = id ? mineIcons.get(id) : /^https?:/.test(raw) ? raw : undefined;
      const png = url ? await grab(url) : null;
      if (png) ref = await storeIcon(png);
    }
    iconCache.set(raw, ref);
    return ref;
  };

  type PC = { cardId: string; title: string; cover: Buffer | null; preview: { title: string; icon: string | null; duration: number }[]; links: string[] };
  const pcs: PC[] = (await pool(mine, 4, async (m) => {
    try {
      const c = await yoto.getContent(userId, m.cardId);
      const chapters: any[] = c.content?.chapters || [];
      const preview = [];
      for (const ch of chapters) {
        const t = ch.tracks?.[0] || {};
        preview.push({ title: ch.title || t.title || "", icon: await iconRef(ch.display?.icon16x16 || t.display?.icon16x16), duration: Number(t.duration || 0) });
      }
      const coverUrl = c.metadata?.cover?.imageL || m.cover;
      return { cardId: m.cardId, title: c.title || m.title, cover: coverUrl ? await grab(coverUrl) : null, preview, links: [] } as PC;
    } catch (e: any) { report.errors.push(`${m.title}: ${e.message}`); return null; }
  })).filter(Boolean) as PC[];

  // match each link to the card whose track names it shares the most words with
  const todo = [...new Set(links.map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x) && !used.has(x) && !isYtUrl(x)))];
  const described = await pool(todo, 4, describeLink);
  const cardWords = pcs.map((p) => [p.title, ...p.preview.map((x) => x.title)].map(words));
  const extra: { url: string; title: string }[] = [];
  todo.forEach((url, li) => {
    const lw = described[li].texts.map(words).filter((w) => w.size);
    let best = -1, bestScore = 0;
    pcs.forEach((_, ci) => {
      let sc = 0;
      for (const a of lw) for (const b of cardWords[ci]) { let k = 0; for (const x of a) if (b.has(x)) k++; const r = k / Math.max(1, Math.min(a.size, b.size)); if (r >= 0.5 && k >= 2 || (r === 1 && k >= 1 && a.size <= 2)) sc += r; }
      if (sc > bestScore) { bestScore = sc; best = ci; }
    });
    if (best >= 0 && bestScore >= 1) pcs[best].links.push(url);
    else extra.push({ url, title: described[li].title });
  });

  for (const p of pcs) {
    const old = await one("select id from library where yoto_card=$1", [p.cardId]);
    const id = old?.id || newId("l_");
    const theme = p.cover ? null : (await autoThemes(userId, [p.title]))[0];
    const cover = p.cover ? p.cover.toString("base64") : await drawCover(p.title, theme, p.preview.map((x) => x.icon || ""), p.preview.map((x) => x.title));
    await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, preview, yoto_card, hidden, updated_at)
             values($1,$2,$3,'',$10,$4,null,$5,$6,$7,$8,$9)
             on conflict (id) do update set theme=coalesce(library.theme,$10), title=$3, cover_png=$4, links=case when $8 then library.links else $5 end, preview=$6, hidden=case when $8 then library.hidden else false end, updated_at=$9`,
      [id, userId, p.title.slice(0, 80), cover, JSON.stringify(p.links), JSON.stringify(p.preview), p.cardId, p.links.length === 0, Date.now(), theme]);
    report.fromYoto.push({ title: p.title, links: p.links.length });
  }
  for (const x of extra) {
    if (await one("select id from library where links @> $1::jsonb", [JSON.stringify([x.url])])) continue;
    await publishLinks(userId, x.title || "כרטיס מוכן", "", null, [x.url]);
    report.extraLinks++;
  }
  return report;
}

/** Removes every hidden library entry (only the admin sees those), with its stored audio, hearts and the like. Cards their owners hid stay. */
export async function purgeHidden(): Promise<number> {
  const rows = await q("select id from library where hidden and hidden_by is distinct from 'hide' and hidden_by is distinct from 'review'");
  for (const r of rows) await forget(r.id).catch(() => {});
  if (!rows.length) return 0;
  const ids = rows.map((r: any) => r.id);
  await q("delete from library_likes where entry_id = any($1::text[])", [ids]);
  await q("delete from library where id = any($1::text[])", [ids]);
  return rows.length;
}
