import { currentUser } from "@/lib/auth";
import { isAdmin } from "@/lib/track";
import { json, fail, originOf } from "@/lib/http";
import { VOICES, MODELS, elReady, monthlyCap, usedThisMonth, elAccount, listOriginals, createOriginal, kickOriginal, splitScript } from "@/lib/originals";

async function admin() { const u = await currentUser().catch(() => null); return u && isAdmin(u.email) ? u : null; }

/** The studio: productions so far, the voices, and how much of this month's reading is left. */
export async function GET() {
  if (!(await admin())) return fail("אין הרשאה", 403);
  const list = await listOriginals();
  return json({
    ready: elReady(), voices: VOICES, models: MODELS, cap: monthlyCap(), used: await usedThisMonth(), account: await elAccount(),
    originals: list.map((o: any) => ({ id: o.id, title: o.title, about: o.about, ages: o.ages, tags: o.tags, voice: o.voice, model: o.model, status: o.status, error: o.error, chars: o.chars,
      entry: o.entry_id, segments: o.segments, tracks: o.tracks.map((t: any, i: number) => ({ n: i, title: t.title, duration: t.duration, v: t.path.slice(-12) })), at: o.created_at })),
  });
}

/** A new production from a script; {preview:true} only shows how the script splits and what it costs. */
export async function POST(req: Request) {
  if (!(await admin())) return fail("אין הרשאה", 403);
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
