import { json, fail, originOf } from "@/lib/http";
import { VOICES, MODELS, elReady, monthlyCap, usedThisMonth, elAccount, listOriginals, createOriginal, kickOriginal, splitScript } from "@/lib/originals";
import { listCharacters, listBeds, listSeries } from "@/lib/studio";
import { MIX_DEFAULTS } from "@/lib/mix";
import { studioAdmin } from "./_admin";

/** The studio: productions so far, characters, backgrounds, series, the voices, and what's left to spend. */
export async function GET() {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  const [list, characters, beds, series] = await Promise.all([listOriginals(), listCharacters(), listBeds(), listSeries()]);
  return json({
    ready: elReady(), voices: VOICES, models: MODELS, cap: monthlyCap(), used: await usedThisMonth(), account: await elAccount(), mixDefaults: MIX_DEFAULTS,
    direct: !process.env.BLOB_READ_WRITE_TOKEN, characters, beds, series,
    originals: list.map((o: any) => ({ id: o.id, title: o.title, about: o.about, ages: o.ages, tags: o.tags, theme: o.theme, voice: o.voice, model: o.model, status: o.status, error: o.error, chars: o.chars,
      entry: o.entry_id, segments: o.segments, character: o.character_id, series: o.series_id, ep: o.ep, publishAt: o.publish_at ? Number(o.publish_at) : null,
      mixed: o.mixed ? { duration: o.mixed.duration, v: String(o.mixed.path).slice(-12) } : null,
      tracks: o.tracks.map((t: any, i: number) => ({ n: i, title: t.title, duration: t.duration, v: t.path.slice(-12) })), at: o.created_at })),
  });
}

/** A new production from a script; {preview:true} only shows how the script splits and what it costs. */
export async function POST(req: Request) {
  if (!(await studioAdmin())) return fail("אין הרשאה", 403);
  const b = await req.json().catch(() => ({}));
  if (b.preview) {
    const parts = splitScript(String(b.script || ""));
    return json({ parts: parts.map((p) => ({ title: p.title, chars: p.text.length })), chars: parts.reduce((a, p) => a + p.text.length, 0) });
  }
  if (!elReady()) return fail("חסר ELEVENLABS_API_KEY ב-Vercel");
  try {
    const id = await createOriginal(b);
    kickOriginal(originOf(req), id);
    return json({ id });
  } catch (e: any) { return fail(e?.message || "נכשל"); }
}
