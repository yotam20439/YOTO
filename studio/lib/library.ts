import { q, one, newId } from "./db";
import { coverPng, chooseIcons, ICON_NAMES } from "./art";
import { createJob } from "./jobs";
import { isYouTube } from "./sources";

export type LibTrack = { title: string; url: string; kind: string; icon: string | null; duration: number };
export type LibEntry = { id: string; title: string; about: string; theme: string | null; tracks: LibTrack[] | null; links: string[] | null; adds: number; owner: string; updated_at: number };

const parse = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
const row = (r: any): LibEntry => ({ id: r.id, title: r.title, about: r.about || "", theme: r.theme, tracks: parse(r.tracks), links: parse(r.links), adds: Number(r.adds || 0), owner: r.owner, updated_at: Number(r.updated_at || 0) });

async function drawCover(title: string, theme: string | null, icons: string[], titles: string[]) {
  const png = await coverPng(title, "", chooseIcons(titles.length ? titles : [title], title), title, { theme: theme || undefined, iconRefs: icons.filter(Boolean) });
  return png.toString("base64");
}

/** What of a card can be shared: every track must come from a public source (no uploaded files). */
export async function shareInfo(userId: string, cardId: string) {
  const card = await one("select * from cards where id=$1 and user_id=$2", [cardId, userId]);
  if (!card) return null;
  const items = await q("select title, url, kind, icon, duration from items where job_id=$1 and card_idx=$2 and included and status='ready' order by pos", [card.job_id, card.idx]);
  const private_ = items.filter((i) => String(i.url).startsWith("blob:")).length;
  const entry = await one("select id, hidden from library where source_card=$1", [cardId]);
  return { card, items, shareable: card.status === "done" && items.length > 0 && private_ === 0, privateCount: private_, shared: entry && !entry.hidden ? entry.id : null };
}

/** Publishes (or refreshes) a snapshot of one of the user's cards. Uploaded files and personal photos are never shared. */
export async function publishCard(userId: string, cardId: string, about = "") {
  const info = await shareInfo(userId, cardId);
  if (!info) throw new Error("הכרטיס לא נמצא");
  if (!info.shareable) throw new Error(info.privateCount ? "בכרטיס יש קבצים שהעליתם מהמכשיר, ואותם אי אפשר לשתף. אפשר לשתף רק כרטיסים שכל הרצועות שלהם מגיעות ממקור ציבורי." : "אפשר לשתף רק כרטיס שכבר נוצר");
  const { card, items } = info;
  const tracks: LibTrack[] = items.map((i) => ({ title: i.title, url: i.url, kind: i.kind, icon: i.icon, duration: Number(i.duration || 0) }));
  const cover = await drawCover(card.title, card.theme, tracks.map((t) => t.icon || ""), tracks.map((t) => t.title));
  const id = (await one("select id from library where source_card=$1", [cardId]))?.id || newId("l_");
  await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, source_card, hidden, updated_at)
           values($1,$2,$3,$4,$5,$6,$7,null,$8,false,$9)
           on conflict (id) do update set title=$3, about=$4, theme=$5, cover_png=$6, tracks=$7, hidden=false, updated_at=$9`,
    [id, userId, card.title, about.slice(0, 200), card.theme, cover, JSON.stringify(tracks), cardId, Date.now()]);
  return id;
}

/** An entry made from links (for cards made outside the site): adding it runs the normal flow with a review step. */
export async function publishLinks(userId: string, title: string, about: string, theme: string | null, links: string[]) {
  const id = newId("l_");
  const cover = await drawCover(title, theme, [], [title, about]);
  await q("insert into library(id, owner, title, about, theme, cover_png, tracks, links, updated_at) values($1,$2,$3,$4,$5,$6,null,$7,$8)",
    [id, userId, title.slice(0, 80), about.slice(0, 200), theme, cover, JSON.stringify(links.slice(0, 20)), Date.now()]);
  return id;
}

export async function listLibrary(text = ""): Promise<LibEntry[]> {
  const rows = await q("select id, owner, title, about, theme, tracks, links, adds, updated_at from library where not hidden order by adds desc, created_at desc limit 200");
  const all = rows.map(row);
  const t = text.trim();
  return t ? all.filter((e) => (e.title + " " + e.about + " " + (e.tracks || []).map((x) => x.title).join(" ")).includes(t)) : all;
}

export async function unpublish(entryId: string, userId: string, admin: boolean) {
  const e = await one("select owner from library where id=$1", [entryId]);
  if (!e) return false;
  if (e.owner !== userId && !admin) return false;
  await q("update library set hidden=true where id=$1", [entryId]);
  return true;
}

/**
 * Adds a library card to the user's own Yoto: a snapshot goes straight to processing (no questions asked),
 * a links entry starts the usual flow with a review step. Returns the new job id.
 */
export async function addToUser(entryId: string, userId: string): Promise<{ jobId: string; review: boolean }> {
  const r = await one("select * from library where id=$1 and not hidden", [entryId]);
  if (!r) throw new Error("הכרטיס כבר לא בספרייה");
  const e = row(r);
  await q("update library set adds=adds+1 where id=$1", [entryId]);
  if (!e.tracks?.length) {
    const jobId = await createJob(userId, e.links || [], e.title);
    return { jobId, review: true };
  }
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, e.title]);
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, `library:${entryId}`, `מהספרייה: ${e.title}`]);
  for (const [i, t] of e.tracks.entries()) {
    const yt = t.kind === "youtube" || isYouTube(t.url);
    const icon = t.icon && (t.icon.startsWith("y:") || ICON_NAMES.includes(t.icon)) ? t.icon : null;
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon)
             values($1,$2,$3,$4,0,$5,$6,$7,$8,true,$9,$10)`,
      [newId("i_"), jobId, sid, i + 1, t.title, t.url, yt ? "youtube" : "online", t.duration || 0, yt ? "waiting_helper" : "pending", icon]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme) values($1,$2,$3,0,$4,$5)", [newId("c_"), jobId, userId, e.title, e.theme]);
  return { jobId, review: false };
}

export async function libraryCover(id: string) {
  return (await one("select cover_png from library where id=$1", [id]))?.cover_png as string | undefined;
}
