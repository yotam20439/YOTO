import { execFile } from "child_process";
import { promises as fs } from "fs";
import os from "os";
import path from "path";
import { readStored } from "./shelf-store";

/**
 * Mixing an episode on our own server (ffmpeg), so a saved music bed and waves are reused for every episode
 * instead of paying to make them again. The shape follows how the Nomi pilot was built:
 * music alone at the start with waves rising softly; the waves stop, the music goes down and the voice starts;
 * under the voice the music ducks; near the end the waves come back, the music lifts a little and fades,
 * and the waves carry on alone to the end.
 */
export type MixOpts = {
  intro: number;      // seconds of music before the voice
  wavesIntro: number; // seconds of waves at the start (they stop before the voice)
  outroWaves: number; // the waves come back this many seconds before the voice ends
  tail: number;       // seconds after the voice: music fading, waves to the end
  musicVol: number;   // 0..1, the music's level when nobody speaks
  wavesVol: number;   // 0..1
  gap: number;        // silence between the parts of the voice
};
export const MIX_DEFAULTS: MixOpts = { intro: 10, wavesIntro: 9, outroWaves: 30, tail: 14, musicVol: 0.35, wavesVol: 0.5, gap: 1.2 };
export const mixOpts = (v: any): MixOpts => {
  const o = { ...MIX_DEFAULTS, ...(typeof v === "string" ? JSON.parse(v) : v || {}) };
  for (const k of Object.keys(MIX_DEFAULTS) as (keyof MixOpts)[]) o[k] = Math.max(0, Math.min(k.endsWith("Vol") ? 1 : 120, Number(o[k]) || 0));
  return o;
};

function bin(): string {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const p = require("ffmpeg-static") as string;
  if (!p) throw new Error("ffmpeg לא זמין בשרת");
  return p;
}
function run(args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(bin(), args, { maxBuffer: 32 * 1024 * 1024, timeout: 200_000 }, (err, _out, errOut) => {
      if (err && !(args.includes("-f") && args.includes("null"))) return reject(new Error(String(errOut || err.message).split("\n").slice(-4).join(" ").slice(0, 300)));
      resolve(String(errOut || ""));
    });
  });
}
async function seconds(file: string) {
  const out = await run(["-hide_banner", "-i", file, "-f", "null", "-"]).catch((e) => String(e.message));
  const all = [...out.matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)];
  const m = all.length ? all[all.length - 1] : /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(out);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

/** Voice parts (stored paths) + optional music and waves (stored paths) → one mp3, and its length in seconds. */
export async function mixEpisode(voice: string[], music: string | null, waves: string | null, o: MixOpts): Promise<{ buf: Buffer; duration: number }> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "mix-"));
  try {
    const vfiles: string[] = [];
    for (const [i, p] of voice.entries()) { const f = path.join(dir, `v${i}.mp3`); await fs.writeFile(f, await readStored(p)); vfiles.push(f); }
    let V = 0;
    for (const f of vfiles) V += await seconds(f);
    V += o.gap * Math.max(0, vfiles.length - 1);
    const intro = music || waves ? o.intro : 0, tail = music || waves ? o.tail : 0;
    const T = intro + V + tail;
    const args = ["-hide_banner", "-y"];
    for (const f of vfiles) args.push("-i", f);
    let n = vfiles.length;
    const mi = music ? n++ : -1, wi = waves ? n++ : -1;
    if (music) { const f = path.join(dir, "music.mp3"); await fs.writeFile(f, await readStored(music)); args.push("-stream_loop", "-1", "-i", f); }
    if (waves) { const f = path.join(dir, "waves.mp3"); await fs.writeFile(f, await readStored(waves)); args.push("-stream_loop", "-1", "-i", f); }
    const fx: string[] = [];
    const fmt = "aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo";
    vfiles.forEach((_, i) => fx.push(`[${i}:a]${fmt}${i < vfiles.length - 1 ? `,apad=pad_dur=${o.gap}` : ""}[p${i}]`));
    fx.push(`${vfiles.map((_, i) => `[p${i}]`).join("")}concat=n=${vfiles.length}:v=0:a=1,adelay=${Math.round(intro * 1000)}:all=1,apad=whole_dur=${T.toFixed(2)},atrim=0:${T.toFixed(2)}[voice]`);
    const mixIn = ["[vout]"];
    if (music) {
      fx.push(`[voice]asplit=2[vout][vkey]`);
      fx.push(`[${mi}:a]${fmt},atrim=0:${T.toFixed(2)},volume=${o.musicVol},afade=t=in:d=4,afade=t=out:st=${Math.max(0, T - 12).toFixed(2)}:d=10[mraw]`);
      fx.push(`[mraw][vkey]sidechaincompress=threshold=0.015:ratio=8:attack=150:release=1800:makeup=1[music]`);
      mixIn.push("[music]");
    } else fx.push(`[voice]anull[vout]`);
    if (waves) {
      const a = Math.min(o.wavesIntro, Math.max(0, intro - 1));
      const sB = Math.max(0, intro + V - o.outroWaves), dB = T - sB;
      fx.push(`[${wi}:a]${fmt},volume=${o.wavesVol},asplit=2[w1][w2]`);
      if (a > 1) { fx.push(`[w1]atrim=0:${a.toFixed(2)},afade=t=in:d=${Math.min(6, a / 2).toFixed(2)},afade=t=out:st=${Math.max(0, a - 3).toFixed(2)}:d=3[wa]`); mixIn.push("[wa]"); }
      else fx.push(`[w1]anullsink`);
      fx.push(`[w2]atrim=0:${dB.toFixed(2)},afade=t=in:d=8,afade=t=out:st=${Math.max(0, dB - 10).toFixed(2)}:d=10,adelay=${Math.round(sB * 1000)}:all=1[wb]`);
      mixIn.push("[wb]");
    }
    fx.push(`${mixIn.join("")}amix=inputs=${mixIn.length}:normalize=0:duration=first,alimiter=limit=0.95[out]`);
    const out = path.join(dir, "out.mp3");
    await run([...args, "-filter_complex", fx.join(";"), "-map", "[out]", "-t", T.toFixed(2), "-c:a", "libmp3lame", "-b:a", "128k", out]);
    return { buf: await fs.readFile(out), duration: Math.round(T) };
  } finally {
    await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/** Seconds of a stored audio file (for background sounds). */
export async function storedSeconds(p: string) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "len-"));
  try { const f = path.join(dir, "a.mp3"); await fs.writeFile(f, await readStored(p)); return Math.round(await seconds(f)); }
  finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
}
