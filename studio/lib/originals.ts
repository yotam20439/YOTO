import { after } from "next/server";
import { q, one, newId } from "./db";
import { put, drop, readStored } from "./shelf-store";
import { internalSecret } from "./auth";
import { isAge } from "./ages";
import { isTag } from "./tags";
import { splitScript, MAX_SEG, type Segment } from "./script";
import { siteUrl } from "@/lib/site";
export { splitScript };

/**
 * "Studio originals": the site's own productions. The admin writes a script, ElevenLabs reads it aloud,
 * the admin listens, fixes a part if a word came out wrong, and publishes it to the library as a ready card.
 * A production can belong to a character (its voice, fixed opening and closing, background music and waves:
 * the episode is then mixed on our server) and to a series (one library card that grows by an episode at a time).
 * Only the admin's script is sent to ElevenLabs, never anything about users.
 */
export const VOICES = [
  { id: "MEuFCMd6dNJqQaLoEa8r", name: "דלית · אישה, טבעי" },
  { id: "s0T0DT6EAPeX57MQpn3I", name: "דנית · אישה, טבעי" },
  { id: "Tbj9UQjXon5RB9MPEyc2", name: "זינה · אישה, חם ורך" },
  { id: "AZzja2JCoYeMe9vDQBll", name: "ארז · גבר, טבעי" },
  { id: "l7Q9rbdCC6j3J5dNlOOg", name: "איתמר · גבר, מקריא" },
];
export const MODELS = ["eleven_v4", "eleven_v3", "eleven_multilingual_v2"];
const API = () => (process.env.ELEVENLABS_API_BASE || "https://api.elevenlabs.io").replace(/\/$/, "");
export const elReady = () => !!process.env.ELEVENLABS_API_KEY;
/** A monthly ceiling of our own, under the plan's, so a mistake can't use up the credits. */
export const monthlyCap = () => Number(process.env.ELEVENLABS_MONTHLY_CHARS || 8000);
const SLICE_MS = 230_000;
/** Credits kept aside so a production never runs the account dry. */
const MARGIN = 200;

export type OTrack = { path: string; bytes: number; title: string; duration: number; icon?: string | null };
export const parse = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
/** A list for a jsonb column: empty means "not set" (then the library guesses from the name). */
export const jl = (v: any) => { const a = parse(v); return Array.isArray(a) && a.length ? JSON.stringify(a) : null; };
const ages = (v: any) => JSON.stringify((Array.isArray(v) ? v : []).filter(isAge));
const tags = (v: any) => JSON.stringify((Array.isArray(v) ? v : []).filter(isTag));

const monthKey = () => `el_chars_${new Date().toISOString().slice(0, 7).replace("-", "")}`;
export async function usedThisMonth() {
  return Number((await one("select v from kv where k=$1", [monthKey()]))?.v || 0);
}
async function addUsed(n: number) {
  await q("insert into kv(k,v) values($1,$2) on conflict (k) do update set v=kv.v+$2", [monthKey(), n]);
}

/** What ElevenLabs itself says is left this month, counting everything done on the account, here or in ElevenLabs. */
export async function elAccount(): Promise<{ used: number; limit: number; left: number; resetsAt: number } | null> {
  if (!elReady()) return null;
  try {
    const r = await fetch(`${API()}/v1/user/subscription`, { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const d = await r.json();
    const used = Number(d.character_count || 0), limit = Number(d.character_limit || 0);
    return { used, limit, left: Math.max(0, limit - used), resetsAt: Number(d.next_character_count_reset_unix || 0) * 1000 };
  } catch { return null; }
}

/** Checks a reading fits both our own monthly ceiling and what is really left on the account. */
async function checkBudget(chars: number) {
  if ((await usedThisMonth()) + chars > monthlyCap()) throw new Error(`הגענו לתקרה החודשית שהגדרנו (${monthlyCap().toLocaleString()} תווים). אפשר להעלות אותה ב-ELEVENLABS_MONTHLY_CHARS ב-Vercel.`);
  const acc = await elAccount();
  if (acc && acc.limit && chars > acc.left - MARGIN) throw new Error(`ב-ElevenLabs נשארו ${acc.left.toLocaleString()} קרדיטים, וההקראה צריכה כ-${chars.toLocaleString()}. אפשר לחכות לחידוש${acc.resetsAt ? ` ב-${new Date(acc.resetsAt).toLocaleDateString("he-IL")}` : ""}.`);
}

async function tts(voice: string, model: string, text: string): Promise<Buffer> {
  const r = await fetch(`${API()}/v1/text-to-speech/${encodeURIComponent(voice)}?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "Content-Type": "application/json", Accept: "audio/mpeg" },
    body: JSON.stringify({ text, model_id: model }),
    signal: AbortSignal.timeout(180_000),
  });
  if (!r.ok) {
    const d: any = await r.json().catch(() => ({}));
    const msg = d?.detail?.message || d?.detail?.status || (typeof d?.detail === "string" ? d.detail : "") || `ElevenLabs החזירו ${r.status}`;
    if (/voice/i.test(msg) && /not.?found|does not exist/i.test(msg)) throw new Error("הקול לא נמצא בחשבון. ב-ElevenLabs, הוסיפו אותו ל-My Voices ונסו שוב.");
    if (r.status === 401) throw new Error("ElevenLabs לא מכירים את המפתח. בדקו את ELEVENLABS_API_KEY ב-Vercel.");
    throw new Error(String(msg).slice(0, 200));
  }
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 500) throw new Error("ElevenLabs החזירו קובץ ריק");
  return buf;
}
/** mp3 at 128 kbit/s: 16,000 bytes a second. */
const secondsOf = (bytes: number) => Math.round(bytes / 16000);

type NewOriginal = { title: string; about?: string; ages?: any; tags?: any; theme?: string | null; voice?: string; model?: string; script: string;
  character_id?: string | null; series_id?: string | null; publish_at?: number | null };

export async function createOriginal(b: NewOriginal) {
  if (!String(b.title || "").trim()) throw new Error("צריך שם להפקה");
  const ch = b.character_id ? await one("select * from characters where id=$1", [b.character_id]) : null;
  // a character's fixed opening and closing frame every episode, each as its own part
  const script = [ch?.opening, b.script, ch?.closing].filter((x) => String(x || "").trim()).join("\n\n---\n\n");
  const segments = splitScript(script);
  if (!segments.length) throw new Error("התסריט ריק");
  const voice = String(ch?.voice || b.voice || VOICES[0].id).trim().slice(0, 60);
  const model = MODELS.includes(String(ch?.model || b.model)) ? String(ch?.model || b.model) : MODELS[0];
  const chars = segments.reduce((a, s) => a + s.text.length, 0);
  await checkBudget(chars);
  const series = b.series_id ? await one("select * from series where id=$1", [b.series_id]) : null;
  const ep = series ? Number((await one("select coalesce(max(ep),0)+1 as n from originals where series_id=$1", [series.id]))?.n || 1) : null;
  const id = newId("o_");
  await q(`insert into originals(id,title,about,ages,tags,theme,voice,model,segments,chars,status,updated_at,character_id,series_id,ep,publish_at)
           values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11,$12,$13,$14,$15)`,
    [id, b.title.trim().slice(0, 80), String(b.about || "").slice(0, 200), ages(b.ages), tags(b.tags), b.theme || null, voice, model,
      JSON.stringify(segments), chars, Date.now(), ch?.id || null, series?.id || null, ep, Number(b.publish_at) || null]);
  return id;
}

export async function listOriginals(): Promise<any[]> {
  const rows = await q("select * from originals order by created_at desc limit 60");
  return rows.map((r: any) => ({ ...r, segments: parse(r.segments) as Segment[], tracks: (parse(r.tracks) || []) as OTrack[], mixed: parse(r.mixed) as OTrack | null, ages: parse(r.ages) || [], tags: parse(r.tags) || [] }));
}

/** Starts (or continues) reading the parts that have no audio yet, in the background. */
export function kickOriginal(origin: string, id: string) {
  const base = siteUrl(origin);
  after(async () => {
    try { await fetch(`${base}/api/admin/studio/${id}/run`, { method: "POST", headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(8000) }); } catch {}
  });
}

/** What goes on the card: the mixed episode when there is one, otherwise the parts as they were read. */
export function finalTracks(r: any): OTrack[] {
  const m = parse(r.mixed) as OTrack | null;
  return m ? [m] : (parse(r.tracks) || []);
}

/** Mixes a character's or series' episode: parts joined, the character's music and waves around them. */
export async function mixOriginal(id: string) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) throw new Error("ההפקה לא נמצאה");
  const tracks: OTrack[] = parse(r.tracks) || [];
  if (!tracks.length || r.voice === "imported") return;
  const ch = r.character_id ? await one("select * from characters where id=$1", [r.character_id]) : null;
  const bed = async (bid: string | null) => (bid ? (await one("select path from beds where id=$1", [bid]))?.path || null : null);
  const { mixEpisode, mixOpts } = await import("./mix");
  const out = await mixEpisode(tracks.map((t) => t.path), await bed(ch?.music_bed), await bed(ch?.waves_bed), mixOpts(ch?.mix));
  const path = await put(`originals/${id}/episode-${Date.now().toString(36)}.mp3`, out.buf, "audio/mpeg");
  const old = parse(r.mixed) as OTrack | null;
  const mixed: OTrack = { path, bytes: out.buf.length, title: r.title, duration: out.duration, icon: ch?.icon || null };
  await q("update originals set mixed=$2, updated_at=$3 where id=$1", [id, JSON.stringify(mixed), Date.now()]);
  if (old && old.path !== path) await drop([old.path]);
}

/** After the reading (or a fix): mix if it needs mixing, then publish, schedule, or wait to be listened to. */
async function afterReading(id: string) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) return;
  if (r.character_id || r.series_id) {
    await q("update originals set status='mixing', updated_at=$2 where id=$1", [id, Date.now()]);
    await mixOriginal(id);
  }
  const wasPublished = !!r.entry_id && (await one("select 1 from library where id=$1", [r.entry_id]));
  await q("update originals set status=$2, error=null, updated_at=$3 where id=$1", [id, r.publish_at ? "scheduled" : wasPublished ? "published" : "ready", Date.now()]);
  if (wasPublished) await refreshPublished(id);
}

/** One slice of work: reads parts in order until done or out of time. Returns whether parts are left. */
export async function runOriginal(id: string): Promise<boolean> {
  const gate = await one(`update originals set status='generating', updated_at=$2 where id=$1 and (status in ('draft','queued') or (status='generating' and updated_at < $3)) returning *`, [id, Date.now(), Date.now() - 5 * 60_000]);
  if (!gate) return false;
  const segs: Segment[] = parse(gate.segments) || [];
  const tracks: OTrack[] = parse(gate.tracks) || [];
  const t0 = Date.now();
  const { notifyAdmins } = await import("./push");
  try {
    for (let i = tracks.length; i < segs.length; i++) {
      if (Date.now() - t0 > SLICE_MS) {
        await q("update originals set status='queued', updated_at=$2 where id=$1", [id, Date.now()]);
        return true;
      }
      const s = segs[i];
      await checkBudget(s.text.length);
      const buf = await tts(gate.voice, gate.model, s.text);
      await addUsed(s.text.length);
      const path = await put(`originals/${id}/${String(i + 1).padStart(2, "0")}.mp3`, buf, "audio/mpeg");
      tracks.push({ path, bytes: buf.length, title: s.title, duration: secondsOf(buf.length) });
      await q("update originals set tracks=$2, done=$3, updated_at=$4 where id=$1", [id, JSON.stringify(tracks), tracks.length, Date.now()]);
    }
    await afterReading(id);
    const r = await one("select status, publish_at from originals where id=$1", [id]);
    await notifyAdmins({ title: "🎙️ ההפקה מוכנה להאזנה", body: `"${gate.title}"${r?.status === "scheduled" ? `: תפורסם ב-${new Date(Number(r.publish_at)).toLocaleString("he-IL", { timeZone: "Asia/Jerusalem" })}` : ": נשאר להאזין ולפרסם."}`, url: "/admin/studio", tag: `orig-${id}` });
    return false;
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 300);
    await q("update originals set status='error', error=$2, updated_at=$3 where id=$1", [id, msg, Date.now()]);
    await notifyAdmins({ title: "🎙️ ההפקה נעצרה", body: `"${gate.title}": ${msg}`.slice(0, 180), url: "/admin/studio", tag: `orig-${id}` });
    return false;
  }
}

/** Reads one part again, with new text if it was fixed. The episode is mixed again, and a published card gets it too. */
export async function redoPart(id: string, idx: number, text?: string, title?: string) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) throw new Error("ההפקה לא נמצאה");
  const segs: Segment[] = parse(r.segments) || [];
  const tracks: OTrack[] = parse(r.tracks) || [];
  if (!segs[idx]) throw new Error("אין חלק כזה");
  if (typeof text === "string" && text.trim()) segs[idx].text = text.trim().slice(0, MAX_SEG);
  if (typeof title === "string" && title.trim()) segs[idx].title = title.trim().slice(0, 80);
  if (!tracks[idx]) {
    await q("update originals set segments=$2, chars=$3 where id=$1", [id, JSON.stringify(segs), segs.reduce((a, s) => a + s.text.length, 0)]);
    return;
  }
  await checkBudget(segs[idx].text.length);
  const buf = await tts(r.voice, r.model, segs[idx].text);
  await addUsed(segs[idx].text.length);
  const path = await put(`originals/${id}/${String(idx + 1).padStart(2, "0")}-${Date.now().toString(36)}.mp3`, buf, "audio/mpeg");
  const old = tracks[idx].path;
  tracks[idx] = { path, bytes: buf.length, title: segs[idx].title, duration: secondsOf(buf.length) };
  await q("update originals set segments=$2, tracks=$3, chars=$4, updated_at=$5 where id=$1", [id, JSON.stringify(segs), JSON.stringify(tracks), segs.reduce((a, s) => a + s.text.length, 0), Date.now()]);
  await drop([old]);
  if (r.character_id || r.series_id) await mixOriginal(id);
  if (r.entry_id || r.status === "published") await refreshPublished(id);
}

export async function syncEntry(entryId: string, tracks: OTrack[]) {
  await q("update library set stored=$2, stored_bytes=$3, store_state='saved', preview=$4, updated_at=$5 where id=$1",
    [entryId, JSON.stringify(tracks), tracks.reduce((a, t) => a + t.bytes, 0), JSON.stringify(tracks.map((t) => ({ title: t.title, icon: t.icon || null, duration: t.duration }))), Date.now()]);
}

/** A published production changed (audio, name, details): its library card follows. */
async function refreshPublished(id: string) {
  const r = await one("select series_id, entry_id from originals where id=$1", [id]);
  if (!r) return;
  const { adminId } = await import("./studio");
  if (r.series_id) { const { publishSeries } = await import("./studio"); await publishSeries(r.series_id, await adminId()); }
  else if (r.entry_id) await publishOriginal(id, await adminId());
}

const COZY = ["moon", "star", "shell", "pillow", "yawn", "beach", "heart", "fish"];

/** Puts a finished production on the shelf (or refreshes it), marked as our production. A series episode joins its series. */
export async function publishOriginal(id: string, adminId: string, origin = "") {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) throw new Error("ההפקה לא נמצאה");
  const tracks = finalTracks(r);
  const segs: Segment[] = parse(r.segments) || [];
  if (!tracks.length || (!r.mixed && (parse(r.tracks) || []).length < segs.length)) throw new Error("עוד לא כל החלקים הוקראו");
  if (r.series_id) {
    await q("update originals set status='published', publish_at=null, updated_at=$2 where id=$1", [id, Date.now()]);
    const { publishSeries, tellFollowers } = await import("./studio");
    const entry = await publishSeries(r.series_id, adminId);
    if (origin) await tellFollowers(r.series_id, origin);
    return entry;
  }
  const { drawCover } = await import("./library");
  const { autoThemes } = await import("./variety");
  const theme = r.theme || (await autoThemes(adminId, [r.title]))[0];
  const ch = r.character_id ? await one("select photo from characters where id=$1", [r.character_id]) : null;
  const photo = r.photo || ch?.photo || null;
  const cover = await drawCover(r.title, theme, [...new Set([...tracks.map((t) => t.icon || ""), ...(r.voice === "imported" || r.character_id ? COZY : [])].filter(Boolean))], tracks.map((t) => t.title), photo ? Buffer.from(photo, "base64") : null);
  const live = r.entry_id ? await one("select id from library where id=$1", [r.entry_id]) : null;
  const entry = live?.id || newId("l_");
  if (live) {
    await q("update library set title=$2, about=$3, theme=$4, cover_png=$5, hidden=false, ages=$6, tags=$7 where id=$1", [entry, r.title, r.about || "", theme, cover, jl(r.ages), jl(r.tags)]);
  } else {
    await q(`insert into library(id, owner, title, about, theme, cover_png, tracks, links, updated_at, ages, tags, pick, original, store_state)
             values($1,$2,$3,$4,$5,$6,null,null,$7,$8,$9,true,true,'saved')`,
      [entry, adminId, r.title, r.about || "", theme, cover, Date.now(), jl(r.ages), jl(r.tags)]);
  }
  await syncEntry(entry, tracks);
  await q("update originals set entry_id=$2, status='published', publish_at=null, theme=$3, updated_at=$4 where id=$1", [id, entry, theme, Date.now()]);
  return entry;
}

/** Name, description, ages, topics, background, publishing time: changed after the fact, the card follows. */
export async function editOriginal(id: string, b: { title?: string; about?: string; ages?: any; tags?: any; theme?: string | null; publish_at?: number | null; photo?: string | null }) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) throw new Error("ההפקה לא נמצאה");
  const title = String(b.title ?? r.title).trim().slice(0, 80) || r.title;
  const pub = b.publish_at === undefined ? r.publish_at : Number(b.publish_at) || null;
  const status = r.status === "published" ? "published" : pub && ["ready", "scheduled"].includes(r.status) ? "scheduled" : r.status === "scheduled" && !pub ? "ready" : r.status;
  await q("update originals set title=$2, about=$3, ages=$4, tags=$5, theme=$6, publish_at=$7, status=$8, photo=coalesce($9, photo), updated_at=$10 where id=$1",
    [id, title, String(b.about ?? r.about ?? "").slice(0, 200), b.ages ? ages(b.ages) : r.ages, b.tags ? tags(b.tags) : r.tags, b.theme === undefined ? r.theme : b.theme || null, pub, status, b.photo || null, Date.now()]);
  const m = parse(r.mixed) as OTrack | null;
  if (m && m.title !== title) await q("update originals set mixed=$2 where id=$1", [id, JSON.stringify({ ...m, title })]);
  if (r.status === "published") await refreshPublished(id);
}

/** Deletes a production and its audio (its own library card goes too; a series loses the episode). */
export async function deleteOriginal(id: string) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) return;
  if (r.entry_id && !r.series_id) {
    await q("delete from library_likes where entry_id=$1", [r.entry_id]);
    await q("delete from library where id=$1", [r.entry_id]);
  }
  const m = parse(r.mixed) as OTrack | null;
  await drop([...((parse(r.tracks) || []) as OTrack[]).map((t) => t.path), ...(m ? [m.path] : [])]);
  await q("delete from originals where id=$1", [id]);
  if (r.series_id && r.status === "published") { const s = await import("./studio"); await s.publishSeries(r.series_id, await s.adminId()); }
}

/** Seconds of an mp3, from its first frame's bitrate (constant-bitrate files, as ElevenLabs makes). */
export function mp3Seconds(buf: Buffer): number {
  let i = 0;
  if (buf.toString("latin1", 0, 3) === "ID3") i = 10 + ((buf[6] & 0x7f) << 21 | (buf[7] & 0x7f) << 14 | (buf[8] & 0x7f) << 7 | (buf[9] & 0x7f));
  for (; i < Math.min(buf.length - 4, 200_000); i++) {
    if (buf[i] !== 0xff || (buf[i + 1] & 0xe0) !== 0xe0) continue;
    const v = (buf[i + 1] >> 3) & 3, idx = (buf[i + 2] >> 4) & 15;
    const k = v === 3 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0][idx] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0][idx];
    if (k) return Math.round(((buf.length - i) * 8) / (k * 1000));
  }
  return secondsOf(buf.length);
}

/** A Yoto icon for the track, found by words in Yoto's public icon list; otherwise one of ours. */
export async function iconFor(words: string[], fallback: string) {
  try {
    const { publicIcons, searchIcons } = await import("./yoto-icons");
    const all = await publicIcons();
    for (const w of words) { const hit = searchIcons(all, w, 1)[0]; if (hit) return `y:${hit.id}`; }
  } catch {}
  return fallback;
}

/** An audio file from a link (ElevenLabs) or one the admin uploaded (stored path) → bytes, checked. */
export async function audioFrom(b: { url?: string; path?: string }): Promise<{ buf: Buffer; path?: string }> {
  if (b.path) {
    if (!/^(studio\/|local:)/.test(b.path)) throw new Error("קובץ לא מוכר");
    return { buf: await readStored(b.path), path: b.path };
  }
  let u: URL;
  try { u = new URL(String(b.url || "")); } catch { throw new Error("הקישור לא תקין"); }
  if (!process.env.STUDIO_IMPORT_ANY_HOST && (u.protocol !== "https:" || !/(^|\.)(elevenlabsusercontent\.com|elevenlabs\.io|storage\.googleapis\.com)$/.test(u.hostname))) throw new Error("אפשר לייבא קישור רק מ-ElevenLabs. קובץ מהמכשיר מעלים בכפתור.");
  const r = await fetch(u, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`הקובץ לא ירד (${r.status}). ייתכן שהקישור פג. העתיקו קישור חדש, או הורידו את הקובץ והעלו אותו.`);
  return { buf: Buffer.from(await r.arrayBuffer()) };
}
const isMp3 = (buf: Buffer) => buf.toString("latin1", 0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);

/**
 * A production finished elsewhere (for example mixed with music in ElevenLabs), from its link or an uploaded file:
 * kept in our storage and put on the shelf as one of our productions, or added to a series (now or at a set time).
 */
export async function importOriginal(adminId: string, b: { url?: string; path?: string; title: string; trackTitle?: string; about?: string; ages?: any; tags?: any; theme?: string | null; icon?: string;
  series_id?: string | null; character_id?: string | null; publish_at?: number | null }, origin = "") {
  if (!String(b.title || "").trim()) throw new Error("צריך שם");
  const got = await audioFrom(b);
  if (!isMp3(got.buf) || got.buf.length < 10_000) throw new Error("הקובץ הוא לא MP3");
  if (got.buf.length > 100 * 1024 * 1024) throw new Error("הקובץ גדול מ-100MB");
  const id = newId("o_");
  const path = got.path || (await put(`originals/${id}/01.mp3`, got.buf, "audio/mpeg"));
  const ch = b.character_id ? await one("select icon from characters where id=$1", [b.character_id]) : null;
  const icon = b.icon || ch?.icon || (await iconFor(["turtle", "sea turtle", "צב"], "shell"));
  const trackTitle = String(b.trackTitle || b.title).trim().slice(0, 80);
  const track: OTrack = { path, bytes: got.buf.length, title: trackTitle, duration: mp3Seconds(got.buf), icon };
  const series = b.series_id ? await one("select id from series where id=$1", [b.series_id]) : null;
  const ep = series ? Number((await one("select coalesce(max(ep),0)+1 as n from originals where series_id=$1", [series.id]))?.n || 1) : null;
  const pub = Number(b.publish_at) || null;
  await q(`insert into originals(id,title,about,ages,tags,theme,voice,model,segments,chars,status,done,tracks,mixed,updated_at,series_id,ep,character_id,publish_at)
           values($1,$2,$3,$4,$5,$6,'imported','imported',$7,0,$8,1,$9,$10,$11,$12,$13,$14,$15)`,
    [id, b.title.trim().slice(0, 80), String(b.about || "").slice(0, 200), ages(b.ages), tags(b.tags), b.theme || null, JSON.stringify([{ title: trackTitle, text: "" }]),
      pub ? "scheduled" : "ready", JSON.stringify([track]), series ? JSON.stringify(track) : null, Date.now(), series?.id || null, ep, b.character_id || null, pub]);
  const entry = pub ? null : await publishOriginal(id, adminId, origin);
  return { id, entry, duration: track.duration, icon, scheduled: pub };
}
