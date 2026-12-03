import { after } from "next/server";
import { q, one, newId } from "./db";
import { put, drop } from "./shelf-store";
import { internalSecret } from "./auth";
import { isAge } from "./ages";
import { isTag } from "./tags";
import { splitScript, MAX_SEG, type Segment } from "./script";
export { splitScript };

/**
 * "Studio originals": the site's own productions. The admin writes a script, ElevenLabs reads it aloud,
 * the admin listens, fixes a part if a word came out wrong, and publishes it to the library as a ready card.
 * Only the admin's script is sent to ElevenLabs, never anything about users.
 * ELEVENLABS_API_KEY is added by the site's owner in Vercel; without it the studio only shows how to set it up.
 */
export const VOICES = [
  { id: "MEuFCMd6dNJqQaLoEa8r", name: "דלית · אישה, טבעי" },
  { id: "s0T0DT6EAPeX57MQpn3I", name: "דנית · אישה, טבעי" },
  { id: "Tbj9UQjXon5RB9MPEyc2", name: "זינה · אישה, חם ורך" },
  { id: "AZzja2JCoYeMe9vDQBll", name: "ארז · גבר, טבעי" },
  { id: "l7Q9rbdCC6j3J5dNlOOg", name: "איתמר · גבר, מקריא" },
];
export const MODELS = ["eleven_v3", "eleven_v4", "eleven_multilingual_v2"];
const API = () => (process.env.ELEVENLABS_API_BASE || "https://api.elevenlabs.io").replace(/\/$/, "");
export const elReady = () => !!process.env.ELEVENLABS_API_KEY;
/** A monthly ceiling of our own, under the plan's, so a mistake can't use up the credits. */
export const monthlyCap = () => Number(process.env.ELEVENLABS_MONTHLY_CHARS || 8000);
const SLICE_MS = 230_000;

export type OTrack = { path: string; bytes: number; title: string; duration: number; icon?: string | null };
const parse = (v: any) => (v == null ? null : typeof v === "string" ? JSON.parse(v) : v);
/** A list for a jsonb column: empty means "not set" (then the library guesses from the name). */
const jl = (v: any) => { const a = parse(v); return Array.isArray(a) && a.length ? JSON.stringify(a) : null; };

const monthKey = () => `el_chars_${new Date().toISOString().slice(0, 7).replace("-", "")}`;
export async function usedThisMonth() {
  return Number((await one("select v from kv where k=$1", [monthKey()]))?.v || 0);
}
async function addUsed(n: number) {
  await q("insert into kv(k,v) values($1,$2) on conflict (k) do update set v=kv.v+$2", [monthKey(), n]);
}

/** What ElevenLabs itself says is left this month (null if it can't be read). */
export async function elAccount(): Promise<{ used: number; limit: number; resetsAt: number } | null> {
  if (!elReady()) return null;
  try {
    const r = await fetch(`${API()}/v1/user/subscription`, { headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) return null;
    const d = await r.json();
    return { used: Number(d.character_count || 0), limit: Number(d.character_limit || 0), resetsAt: Number(d.next_character_count_reset_unix || 0) * 1000 };
  } catch { return null; }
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

export async function createOriginal(b: { title: string; about?: string; ages?: any; tags?: any; theme?: string | null; voice: string; model: string; script: string }) {
  const segments = splitScript(b.script);
  if (!String(b.title || "").trim()) throw new Error("צריך שם להפקה");
  if (!segments.length) throw new Error("התסריט ריק");
  const voice = String(b.voice || VOICES[0].id).trim().slice(0, 60);
  const model = MODELS.includes(b.model) ? b.model : MODELS[0];
  const chars = segments.reduce((a, s) => a + s.text.length, 0);
  const id = newId("o_");
  await q(`insert into originals(id,title,about,ages,tags,theme,voice,model,segments,chars,status,updated_at) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft',$11)`,
    [id, b.title.trim().slice(0, 80), String(b.about || "").slice(0, 200), JSON.stringify((Array.isArray(b.ages) ? b.ages : []).filter(isAge)),
      JSON.stringify((Array.isArray(b.tags) ? b.tags : []).filter(isTag)), b.theme || null, voice, model, JSON.stringify(segments), chars, Date.now()]);
  return id;
}

export async function listOriginals(): Promise<any[]> {
  const rows = await q("select * from originals order by created_at desc limit 50");
  return rows.map((r: any) => ({ ...r, segments: parse(r.segments) as Segment[], tracks: (parse(r.tracks) || []) as OTrack[], ages: parse(r.ages) || [], tags: parse(r.tags) || [] }));
}

/** Starts (or continues) reading the parts that have no audio yet, in the background. */
export function kickOriginal(origin: string, id: string) {
  const base = (process.env.APP_URL || origin).replace(/\/$/, "");
  after(async () => {
    try { await fetch(`${base}/api/admin/studio/${id}/run`, { method: "POST", headers: { "x-internal": internalSecret() }, signal: AbortSignal.timeout(8000) }); } catch {}
  });
}

/** One slice of work: reads parts in order until done or out of time. Returns whether parts are left. */
export async function runOriginal(id: string): Promise<boolean> {
  const gate = await one(`update originals set status='generating', updated_at=$2 where id=$1 and (status in ('draft','queued') or (status='generating' and updated_at < $3)) returning *`, [id, Date.now(), Date.now() - 5 * 60_000]);
  if (!gate) return false;
  const segs: Segment[] = parse(gate.segments) || [];
  const tracks: OTrack[] = parse(gate.tracks) || [];
  const t0 = Date.now();
  try {
    for (let i = tracks.length; i < segs.length; i++) {
      if (Date.now() - t0 > SLICE_MS) {
        await q("update originals set status='queued', updated_at=$2 where id=$1", [id, Date.now()]);
        return true;
      }
      const s = segs[i];
      if ((await usedThisMonth()) + s.text.length > monthlyCap()) throw new Error(`הגענו לתקרה החודשית שהגדרנו (${monthlyCap().toLocaleString()} תווים). אפשר להעלות אותה ב-ELEVENLABS_MONTHLY_CHARS ב-Vercel.`);
      const buf = await tts(gate.voice, gate.model, s.text);
      await addUsed(s.text.length);
      const path = await put(`originals/${id}/${String(i + 1).padStart(2, "0")}.mp3`, buf, "audio/mpeg");
      tracks.push({ path, bytes: buf.length, title: s.title, duration: secondsOf(buf.length) });
      await q("update originals set tracks=$2, done=$3, updated_at=$4 where id=$1", [id, JSON.stringify(tracks), tracks.length, Date.now()]);
    }
    await q("update originals set status='ready', error=null, updated_at=$2 where id=$1", [id, Date.now()]);
    const { notifyAdmins } = await import("./push");
    await notifyAdmins({ title: "🎙️ ההפקה מוכנה להאזנה", body: `"${gate.title}": ${tracks.length} חלקים. נשאר להאזין ולפרסם.`, url: "/admin/studio", tag: `orig-${id}` });
    return false;
  } catch (e: any) {
    const msg = String(e?.message || e).slice(0, 300);
    await q("update originals set status='error', error=$2, updated_at=$3 where id=$1", [id, msg, Date.now()]);
    const { notifyAdmins } = await import("./push");
    await notifyAdmins({ title: "🎙️ ההקראה נעצרה", body: `"${gate.title}": ${msg}`.slice(0, 180), url: "/admin/studio", tag: `orig-${id}` });
    return false;
  }
}

/** Reads one part again, with new text if it was fixed. A published card gets the new audio too. */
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
  if ((await usedThisMonth()) + segs[idx].text.length > monthlyCap()) throw new Error("הגענו לתקרה החודשית שהגדרנו");
  const buf = await tts(r.voice, r.model, segs[idx].text);
  await addUsed(segs[idx].text.length);
  const path = await put(`originals/${id}/${String(idx + 1).padStart(2, "0")}-${Date.now().toString(36)}.mp3`, buf, "audio/mpeg");
  const old = tracks[idx].path;
  tracks[idx] = { path, bytes: buf.length, title: segs[idx].title, duration: secondsOf(buf.length) };
  await q("update originals set segments=$2, tracks=$3, chars=$4, updated_at=$5 where id=$1", [id, JSON.stringify(segs), JSON.stringify(tracks), segs.reduce((a, s) => a + s.text.length, 0), Date.now()]);
  if (r.entry_id) await syncEntry(r.entry_id, tracks);
  await drop([old]);
}

async function syncEntry(entryId: string, tracks: OTrack[]) {
  await q("update library set stored=$2, stored_bytes=$3, store_state='saved', preview=$4, updated_at=$5 where id=$1",
    [entryId, JSON.stringify(tracks), tracks.reduce((a, t) => a + t.bytes, 0), JSON.stringify(tracks.map((t) => ({ title: t.title, icon: t.icon || null, duration: t.duration }))), Date.now()]);
}

/** Puts a finished production on the shelf (or refreshes it), marked as our pick. */
export async function publishOriginal(id: string, adminId: string) {
  const r = await one("select * from originals where id=$1", [id]);
  if (!r) throw new Error("ההפקה לא נמצאה");
  const tracks: OTrack[] = parse(r.tracks) || [];
  const segs: Segment[] = parse(r.segments) || [];
  if (!tracks.length || tracks.length < segs.length) throw new Error("עוד לא כל החלקים הוקראו");
  const { drawCover } = await import("./library");
  const { autoThemes } = await import("./variety");
  const theme = r.theme || (await autoThemes(adminId, [r.title]))[0];
  const cover = await drawCover(r.title, theme, [...new Set([...tracks.map((t) => t.icon || ""), ...(r.voice === "imported" ? ["moon", "star", "shell", "pillow", "yawn", "beach", "heart", "fish"] : [])].filter(Boolean))], tracks.map((t) => t.title));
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
  await q("update originals set entry_id=$2, status='published', theme=$3, updated_at=$4 where id=$1", [id, entry, theme, Date.now()]);
  return entry;
}

/** Deletes a production and its audio (the library card goes too). */
export async function deleteOriginal(id: string) {
  const r = await one("select tracks, entry_id from originals where id=$1", [id]);
  if (!r) return;
  if (r.entry_id) {
    await q("delete from library_likes where entry_id=$1", [r.entry_id]);
    await q("delete from library where id=$1", [r.entry_id]);
  }
  await drop(((parse(r.tracks) || []) as OTrack[]).map((t) => t.path));
  await q("delete from originals where id=$1", [id]);
}

/** Seconds of an mp3, from its first frame's bitrate (constant-bitrate files, as ElevenLabs makes). */
function mp3Seconds(buf: Buffer): number {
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
async function iconFor(words: string[], fallback: string) {
  try {
    const { publicIcons, searchIcons } = await import("./yoto-icons");
    const all = await publicIcons();
    for (const w of words) { const hit = searchIcons(all, w, 1)[0]; if (hit) return `y:${hit.id}`; }
  } catch {}
  return fallback;
}

/**
 * A production finished elsewhere (for example mixed with music in ElevenLabs): the server fetches the audio file
 * from its link, keeps it in our storage and puts it on the shelf as one of our productions.
 */
export async function importOriginal(adminId: string, b: { url: string; title: string; trackTitle?: string; about?: string; ages?: any; tags?: any; theme?: string | null; icon?: string }) {
  let u: URL;
  try { u = new URL(String(b.url || "")); } catch { throw new Error("הקישור לא תקין"); }
  if (!process.env.STUDIO_IMPORT_ANY_HOST && (u.protocol !== "https:" || !/(^|\.)(elevenlabsusercontent\.com|elevenlabs\.io|storage\.googleapis\.com)$/.test(u.hostname))) throw new Error("אפשר לייבא רק קובץ מ-ElevenLabs");
  if (!String(b.title || "").trim()) throw new Error("צריך שם לכרטיס");
  const r = await fetch(u, { signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`הקובץ לא ירד (${r.status}). ייתכן שהקישור פג. בקשו קישור חדש.`);
  const buf = Buffer.from(await r.arrayBuffer());
  const mp3 = buf.toString("latin1", 0, 3) === "ID3" || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0);
  if (!mp3 || buf.length < 10_000) throw new Error("מה שירד הוא לא קובץ MP3");
  if (buf.length > 100 * 1024 * 1024) throw new Error("הקובץ גדול מ-100MB");
  const id = newId("o_");
  const path = await put(`originals/${id}/01.mp3`, buf, "audio/mpeg");
  const icon = b.icon || (await iconFor(["turtle", "sea turtle", "צב"], "shell"));
  const trackTitle = String(b.trackTitle || b.title).trim().slice(0, 80);
  const track: OTrack = { path, bytes: buf.length, title: trackTitle, duration: mp3Seconds(buf), icon };
  await q(`insert into originals(id,title,about,ages,tags,theme,voice,model,segments,chars,status,done,tracks,updated_at) values($1,$2,$3,$4,$5,$6,'imported','imported',$7,0,'ready',1,$8,$9)`,
    [id, b.title.trim().slice(0, 80), String(b.about || "").slice(0, 200), JSON.stringify((Array.isArray(b.ages) ? b.ages : []).filter(isAge)),
      JSON.stringify((Array.isArray(b.tags) ? b.tags : []).filter(isTag)), b.theme || null, JSON.stringify([{ title: trackTitle, text: "" }]), JSON.stringify([track]), Date.now()]);
  const entry = await publishOriginal(id, adminId);
  return { id, entry, duration: track.duration, icon };
}
