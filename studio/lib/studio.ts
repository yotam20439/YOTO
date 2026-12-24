import { q, one, newId } from "./db";
import { put, drop } from "./shelf-store";
import { isAge } from "./ages";
import { isTag } from "./tags";
import { finalTracks, parse, jl, syncEntry, audioFrom, iconFor, mp3Seconds, type OTrack } from "./originals";
import { VOICES, MODELS } from "./originals";
import { mixOpts } from "./mix";
import { siteUrl } from "@/lib/site";

/**
 * The studio's building blocks around productions:
 *  - characters: a voice, a fixed opening and closing, a background (music + waves), a picture and an icon;
 *  - background sounds, saved once and reused by every episode (mixed on our server, so they cost nothing again);
 *  - series: one library card that grows by an episode at a time. Families who add it get a card that follows
 *    the series' own podcast feed, so every new episode reaches their player by itself.
 */
const base = () => siteUrl("https://stud-yo.vercel.app");
const str = (v: any, n: number) => String(v ?? "").trim().slice(0, n);

export async function adminId(): Promise<string> {
  const emails = (process.env.ADMIN_EMAILS || "").toLowerCase().split(/[,\s]+/).filter(Boolean);
  const u = await one("select id from users where lower(email) = any($1) order by created_at limit 1", [emails]);
  if (!u) throw new Error("אין חשבון מנהל");
  return u.id;
}

/* ---------------- characters ---------------- */

export async function listCharacters() {
  return (await q("select id, name, voice, model, opening, closing, music_bed, waves_bed, mix, icon, (photo is not null) as has_photo from characters order by created_at")).map((c) => ({ ...c, mix: mixOpts(c.mix) }));
}

export async function saveCharacter(b: any) {
  const name = str(b.name, 40);
  if (!name) throw new Error("צריך שם לדמות");
  const voice = str(b.voice, 60) || VOICES[0].id;
  const model = MODELS.includes(b.model) ? b.model : MODELS[0];
  let icon: string | null = b.icon ? str(b.icon, 90) : null;
  // an icon by name ("turtle"): looked up in Yoto's public icons once, then kept
  if (icon && !/^(y:|p:)/.test(icon) && !/^[a-z0-9]{2,20}$/.test(icon)) icon = await iconFor([icon], "star");
  else if (icon && /^[a-z]{3,20}$/.test(icon)) { const { ICON_NAMES } = await import("./art"); if (!ICON_NAMES.includes(icon)) icon = await iconFor([icon], "star"); }
  const photo = typeof b.photo === "string" && b.photo.length > 100 ? b.photo.replace(/^data:image\/\w+;base64,/, "").slice(0, 3_000_000) : null;
  const mix = JSON.stringify(mixOpts(b.mix));
  const beds = [b.music_bed || null, b.waves_bed || null];
  if (b.id) {
    await q(`update characters set name=$2, voice=$3, model=$4, opening=$5, closing=$6, music_bed=$7, waves_bed=$8, mix=$9, icon=$10, photo=coalesce($11, photo) where id=$1`,
      [b.id, name, voice, model, str(b.opening, 4000), str(b.closing, 4000), ...beds, mix, icon, photo]);
    if (b.removePhoto) await q("update characters set photo=null where id=$1", [b.id]);
    return b.id as string;
  }
  const id = newId("ch_");
  await q("insert into characters(id,name,voice,model,opening,closing,music_bed,waves_bed,mix,icon,photo) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)",
    [id, name, voice, model, str(b.opening, 4000), str(b.closing, 4000), ...beds, mix, icon, photo]);
  return id;
}

export async function deleteCharacter(id: string) { await q("delete from characters where id=$1", [id]); }

/* ---------------- background sounds ---------------- */

export async function listBeds() {
  return q("select id, name, kind, bytes, duration from beds order by kind, created_at");
}

/** A music bed or waves from an ElevenLabs link or an uploaded file. */
export async function addBed(b: { name: string; kind: string; url?: string; path?: string }) {
  const name = str(b.name, 60);
  if (!name) throw new Error("צריך שם לרקע");
  const kind = b.kind === "waves" ? "waves" : "music";
  const got = await audioFrom(b);
  if (got.buf.length < 2000) throw new Error("הקובץ ריק");
  const id = newId("bd_");
  const path = got.path || (await put(`studio/beds/${id}.mp3`, got.buf, "audio/mpeg"));
  let duration = mp3Seconds(got.buf);
  try { const { storedSeconds } = await import("./mix"); duration = (await storedSeconds(path)) || duration; } catch {}
  await q("insert into beds(id,name,kind,path,bytes,duration) values($1,$2,$3,$4,$5,$6)", [id, name, kind, path, got.buf.length, duration]);
  return id;
}

export async function deleteBed(id: string) {
  const r = await one("delete from beds where id=$1 returning path", [id]);
  if (r) await drop([r.path]);
  await q("update characters set music_bed=null where music_bed=$1", [id]);
  await q("update characters set waves_bed=null where waves_bed=$1", [id]);
}
export async function bedPath(id: string) { return (await one("select path from beds where id=$1", [id]))?.path as string | undefined; }

/* ---------------- series ---------------- */

export async function listSeries() {
  return q(`select s.id, s.title, s.about, s.ages, s.tags, s.theme, s.character_id, s.entry_id, (s.photo is not null) as has_photo,
    (select count(*)::int from originals o where o.series_id=s.id and o.status='published') as published,
    (select count(*)::int from originals o where o.series_id=s.id and o.status<>'published') as waiting,
    (select count(*)::int from cards c join sources src on src.job_id=c.job_id where c.follow and src.url like '%/api/series/' || s.id || '/feed%') as followers
    from series s order by s.created_at desc`);
}

export async function saveSeries(b: any) {
  const title = str(b.title, 80);
  if (!title) throw new Error("צריך שם לסדרה");
  const a = JSON.stringify((Array.isArray(b.ages) ? b.ages : []).filter(isAge)), t = JSON.stringify((Array.isArray(b.tags) ? b.tags : []).filter(isTag));
  const photo = typeof b.photo === "string" && b.photo.length > 100 ? b.photo.replace(/^data:image\/\w+;base64,/, "").slice(0, 3_000_000) : null;
  if (b.id) {
    await q("update series set title=$2, about=$3, ages=$4, tags=$5, theme=$6, character_id=$7, photo=coalesce($8, photo), updated_at=$9 where id=$1",
      [b.id, title, str(b.about, 200), a, t, b.theme || null, b.character_id || null, photo, Date.now()]);
    if ((await one("select entry_id from series where id=$1", [b.id]))?.entry_id) await publishSeries(b.id, await adminId());
    return b.id as string;
  }
  const id = newId("se_");
  await q("insert into series(id,title,about,ages,tags,theme,character_id,photo,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9)",
    [id, title, str(b.about, 200), a, t, b.theme || null, b.character_id || null, photo, Date.now()]);
  return id;
}

/** The published episodes, oldest first, each as one track named with its number. */
export async function seriesEpisodes(seriesId: string) {
  const rows = await q("select * from originals where series_id=$1 and status='published' order by ep, created_at", [seriesId]);
  return rows.map((r) => {
    const t = finalTracks(r);
    // an episode is one track; a production made of parts with no mix still plays as its first part onward
    const main: OTrack = t.length === 1 ? t[0] : { ...t[0], duration: t.reduce((a, x) => a + x.duration, 0) };
    return { ep: Number(r.ep || 0), id: r.id, title: r.title, track: { ...main, title: `${r.ep ? `פרק ${r.ep}: ` : ""}${r.title}`.slice(0, 80) }, at: Number(r.updated_at || 0), about: r.about || "" };
  });
}

/** Builds (or refreshes) the series' library card from its published episodes. */
export async function publishSeries(seriesId: string, owner: string) {
  const s = await one("select * from series where id=$1", [seriesId]);
  if (!s) throw new Error("הסדרה לא נמצאה");
  const eps = await seriesEpisodes(seriesId);
  const tracks = eps.map((e) => e.track);
  const ch = s.character_id ? await one("select photo, icon from characters where id=$1", [s.character_id]) : null;
  const photo = s.photo || ch?.photo || null;
  const { drawCover } = await import("./library");
  const theme = s.theme || "sunset";
  const cover = await drawCover(s.title, theme, [...new Set([ch?.icon || "", ...tracks.map((t) => t.icon || ""), "moon", "star", "shell", "pillow", "yawn", "beach", "heart"].filter(Boolean))], tracks.map((t) => t.title), photo ? Buffer.from(photo, "base64") : null);
  const live = s.entry_id ? await one("select id from library where id=$1", [s.entry_id]) : null;
  const entry = live?.id || newId("l_");
  if (live) {
    await q("update library set title=$2, about=$3, theme=$4, cover_png=$5, hidden=$6, ages=$7, tags=$8, series_id=$9 where id=$1", [entry, s.title, s.about || "", theme, cover, !tracks.length, jl(s.ages), jl(s.tags), seriesId]);
  } else {
    await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, updated_at, ages, tags, pick, original, store_state, series_id, hidden)
             values($1,$2,$3,$4,$5,$6,null,null,$7,$8,$9,true,true,'saved',$10,$11)`,
      [entry, owner, s.title, s.about || "", theme, cover, Date.now(), jl(s.ages), jl(s.tags), seriesId, !tracks.length]);
  }
  await syncEntry(entry, tracks);
  await q("update series set entry_id=$2, updated_at=$3 where id=$1", [seriesId, entry, Date.now()]);
  return entry;
}

export const feedSig = (seriesId: string) => require("crypto").createHmac("sha256", `feed:${require("./secret").sessionSecret("dev-secret")}`).update(seriesId).digest("base64url").slice(0, 22) as string;
export const feedUrl = (seriesId: string) => `${base()}/api/series/${seriesId}/feed.xml?k=${feedSig(seriesId)}`;
/** An episode's audio is fetched by our own server only (when it builds a card), so its link carries a signature: no download from outside. */
export const episodeSig = (seriesId: string, ep: number) => require("crypto").createHmac("sha256", `ep:${require("./secret").sessionSecret("dev-secret")}`).update(`${seriesId}:${ep}`).digest("base64url").slice(0, 22) as string;
export const episodeUrl = (seriesId: string, ep: number) => `${base()}/api/series/${seriesId}/ep/${ep}.mp3?k=${episodeSig(seriesId, ep)}`;

const xml = (s: string) => String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const hms = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** The series as a podcast feed, newest first: what followed cards read every morning. */
export async function seriesFeed(seriesId: string) {
  const s = await one("select title, about from series where id=$1", [seriesId]);
  if (!s) return null;
  const eps = (await seriesEpisodes(seriesId)).reverse();
  const items = eps.map((e) => `<item><title>${xml(e.track.title)}</title><guid isPermaLink="false">${xml(`${seriesId}-${e.ep}-${e.id}`)}</guid><pubDate>${new Date(e.at || Date.now()).toUTCString()}</pubDate>`
    + `<description>${xml(e.about)}</description><itunes:duration>${hms(e.track.duration)}</itunes:duration><enclosure url="${xml(episodeUrl(seriesId, e.ep))}" length="${e.track.bytes}" type="audio/mpeg"/></item>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"><channel><title>${xml(s.title)}</title><description>${xml(s.about || "")}</description><language>he</language><link>${base()}</link>${items}</channel></rss>`;
}

export async function episodeTrack(seriesId: string, ep: number) {
  return (await seriesEpisodes(seriesId)).find((e) => e.ep === ep)?.track || null;
}

/** A family adds the series: a card that follows the series feed, with the episodes published so far. */
export async function seriesJob(seriesId: string, userId: string, keep: Set<number> | null = null) {
  const s = await one("select s.*, l.cover_png from series s left join library l on l.id=s.entry_id where s.id=$1", [seriesId]);
  if (!s) throw new Error("הסדרה כבר לא בספרייה");
  const eps = await seriesEpisodes(seriesId);
  const jobId = newId("j_");
  await q("insert into jobs(id,user_id,title,status) values($1,$2,$3,'processing')", [jobId, userId, s.title]);
  const sid = newId("s_");
  await q("insert into sources(id,job_id,url,kind,status,label) values($1,$2,$3,'online','ready',$4)", [sid, jobId, feedUrl(seriesId), `פודקאסט: ${s.title}`]);
  let pos = 0;
  for (const [i, e] of eps.entries()) {
    if (keep && !keep.has(i)) continue;
    await q(`insert into items(id,job_id,source_id,pos,card_idx,title,url,kind,duration,included,status,icon) values($1,$2,$3,$4,0,$5,$6,'online',$7,true,'pending',$8)`,
      [newId("i_"), jobId, sid, ++pos, e.track.title, episodeUrl(seriesId, e.ep), e.track.duration, e.track.icon || null]);
  }
  await q("insert into cards(id,job_id,user_id,idx,title,theme,photo,exact_cover,follow,follow_checked) values($1,$2,$3,0,$4,$5,$6,true,true,$7)",
    [newId("c_"), jobId, userId, s.title, s.theme, s.cover_png, Date.now()]);
  return jobId;
}

/** A new episode is out: every card following the series gets it now (not only at the morning round). */
export async function tellFollowers(seriesId: string, origin: string) {
  const { checkCard } = await import("./follow");
  const { kick } = await import("./kick");
  const cards = await q("select distinct c.id, c.job_id from cards c join sources s on s.job_id=c.job_id where c.follow and c.status='done' and s.url=$1", [feedUrl(seriesId)]);
  for (const c of cards) {
    try { if (await checkCard(c.id)) kick(origin, c.job_id); } catch (e) { console.error("series follower", c.id, e); }
  }
  return cards.length;
}

/** Episodes whose time came: published (from site visits every 10 minutes, and the morning job). */
export async function publishDue(origin = base()) {
  const due = await q("select id, series_id from originals where status='scheduled' and publish_at <= $1 order by publish_at limit 5", [Date.now()]);
  if (!due.length) return 0;
  const { publishOriginal } = await import("./originals");
  const admin = await adminId();
  const { notifyAdmins } = await import("./push");
  for (const d of due) {
    try {
      await publishOriginal(d.id, admin, origin);
      const r = await one("select title from originals where id=$1", [d.id]);
      await notifyAdmins({ title: "📚 פרק חדש פורסם", body: `"${r?.title}" עלה לספרייה בזמן שקבעת.`, url: "/admin/studio", tag: `pub-${d.id}` });
    } catch (e: any) {
      await q("update originals set status='error', error=$2 where id=$1", [d.id, `הפרסום המתוזמן נכשל: ${String(e?.message || e).slice(0, 200)}`]);
    }
  }
  return due.length;
}
