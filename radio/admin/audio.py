"""אודיו: בדיקת קבצים, השוואת עוצמה, קריינות עם cache, וצלילי פתיחה מקוריים."""
import hashlib
import json
import os
import re
import subprocess
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

SAFE = ["-protocol_whitelist", "file,pipe"]
FORMATS = {"mp3", "wav", "mov,mp4,m4a,3gp,3g2,mj2"}
LUFS = -16


class AudioError(Exception):
    pass


def run(args, **k):
    r = subprocess.run(args, capture_output=True, **k)
    if r.returncode:
        raise AudioError(r.stderr.decode("utf-8", "ignore")[-300:])
    return r


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", *SAFE, "-show_entries", "format=duration,format_name:stream=codec_type",
                        "-of", "json", str(path)], capture_output=True, timeout=60)
    try:
        j = json.loads(r.stdout)
        ok = j["format"]["format_name"] in FORMATS and any(s["codec_type"] == "audio" for s in j["streams"])
        dur = float(j["format"]["duration"])
    except (ValueError, KeyError):
        ok, dur = False, 0
    if not ok or dur < .3:
        raise AudioError("הקובץ אינו קובץ שמע תקין (MP3, M4A או WAV)")
    return dur


def master(src, dst, fade=1.2, lufs=LUFS):
    """חותך שקט בקצוות, משווה עוצמה ומקודד ל-MP3 אחיד. מחזיר משך מדויק."""
    if probe(src) > 5400:
        raise AudioError("הקובץ ארוך משעה וחצי")
    cut = "silenceremove=start_periods=1:start_threshold=-50dB"
    base = f"{cut},areverse,{cut},areverse"
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "a.wav"
        run(["ffmpeg", "-y", "-v", "error", *SAFE, "-i", str(src), "-vn", "-map", "0:a:0", "-af", base, "-ar", "44100", "-ac", "2", str(wav)])
        dur = probe(wav)
        r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(wav), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True)
        m = re.findall(r"I:\s+(-?[\d.]+) LUFS", r.stderr)
        level = float(m[-1]) if m else lufs
        gain = max(-30, min(20, lufs - level)) if level > -69 else 0
        fades = f",afade=t=in:d=0.01,afade=t=out:st={max(0, dur - fade):.3f}:d={fade}" if fade else ""
        run(["ffmpeg", "-y", "-v", "error", "-i", str(wav), "-af", f"volume={gain:.2f}dB,alimiter=limit=0.89:level=disabled{fades}",
             "-map_metadata", "-1", "-b:a", "128k", "-ar", "44100", str(dst)])
    return dur


# ---------- קריינות ----------
PROVIDER = os.getenv("TTS_PROVIDER", "elevenlabs" if os.getenv("ELEVENLABS_API_KEY") else "off")
MODEL = os.getenv("ELEVENLABS_MODEL_ID", "eleven_v3")
VOICE = os.getenv("ELEVENLABS_VOICE_ID", "")


def voice_key(text, bed):
    """אותו טקסט, קול ורקע = אותו קובץ. כך לא משלמים פעמיים."""
    return old_key(text, {"day": f"game{BED_DB}"}.get(bed, bed))


def old_key(text, bed="day"):
    """השם של קטע שהוקלט לפני שהרקע הוחלף (24.12.2026)."""
    h = hashlib.sha256(json.dumps([PROVIDER, MODEL, VOICE, bed, text], ensure_ascii=False).encode()).hexdigest()[:24]
    return f"radio/cache/{h}.mp3"


cost = {"last": 0}


def synth(text, dst, voice=None):
    if PROVIDER == "placeholder":  # צליל במקום דיבור, לבדיקות בלבד
        run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi", "-i", f"sine=f=220:d={max(1.5, len(text) / 14):.2f}",
             "-af", "tremolo=f=4:d=0.9", str(dst)])
        return 0
    if PROVIDER != "elevenlabs":
        raise AudioError("הקריינות כבויה. צריך להגדיר ELEVENLABS_API_KEY ו-ELEVENLABS_VOICE_ID")
    if not VOICE:
        raise AudioError("חסר ELEVENLABS_VOICE_ID")
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice or VOICE}?output_format=mp3_44100_128",
        data=json.dumps({"text": text, "model_id": MODEL, **({} if voice else {"language_code": "he"})}).encode(),
        headers={"xi-api-key": os.environ["ELEVENLABS_API_KEY"], "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            Path(dst).write_bytes(r.read())
            cost["last"] = int(r.headers.get("character-cost") or len(text))  # כמה קרדיטים באמת ירדו
    except urllib.error.HTTPError as e:
        raise AudioError(f"ElevenLabs החזיר שגיאה {e.code}: {e.read().decode('utf-8', 'ignore')[:200]}")
    except OSError as e:
        raise AudioError(f"אין חיבור ל-ElevenLabs: {e}")


def dry_key(text):
    """הדיבור לבדו, בלי מוזיקה. נשמר, ולכן החלפת רקע לא עולה קרדיטים."""
    h = hashlib.sha256(json.dumps([PROVIDER, MODEL, VOICE, "dry", text], ensure_ascii=False).encode()).hexdigest()[:24]
    return f"radio/dry/{h}.mp3"


def speak(text, dst):
    """מקליט את הדיבור בלבד. זה השלב היחיד שעולה קרדיטים."""
    with tempfile.TemporaryDirectory() as d:
        raw = Path(d) / "raw.mp3"
        synth(text, raw)
        return master(raw, dst, fade=0, lufs=LUFS + 1)


def mix(dry, dst, bed=None):
    """bed: day (המנגינה של התחנה) / open, close (פתיח וסגיר לתוכנית) / calm / jingle / None. מחזיר משך."""
    dur = probe(dry)
    if bed == "jingle":
        return jingle(dry, dur, dst)
    if bed in ("day", "open", "close"):
        return game(dry, dur, bed, dst)
    total = dur + (1.6 if bed else .5)
    if bed:
        f = (f"[0:a]adelay=500:all=1,apad=whole_dur={total}[v];[1:a]atrim=0:{total},volume=-20dB,"
             f"afade=t=in:d=0.4,afade=t=out:st={total - 1}:d=1[b];[v][b]amix=2:normalize=0:duration=longest,atrim=0:{total}")
        args = ["-stream_loop", "-1", "-i", str(bed_file(bed))]
    else:
        f, args = f"[0:a]adelay=100:all=1,apad=whole_dur={total}", []
    run(["ffmpeg", "-y", "-v", "error", "-i", str(dry), *args, "-filter_complex", f, "-t", str(total), "-b:a", "128k",
         "-ar", "44100", "-ac", "2", str(dst)])
    return total


GAME, BAR, BED_DB = Path(__file__).parent / "seed" / "game", 2., -13  # A Pocket Full of Games: 120 פעימות בדקה, תיבה = 2 שניות


def game(dry, dur, kind, dst):
    """הדיבור מעל המנגינה של התחנה. בפתיח היא מתחילה לבד, ובסוף עולה שוב; בסגיר היא נגמרת אחרי הדיבור. הכול על הפעימה."""
    import numpy as np
    sr = 44100

    def load(p, ch=2):
        r = run(["ffmpeg", "-v", "error", "-i", str(p), "-f", "f32le", "-ar", str(sr), "-ac", str(ch), "-"])
        return np.frombuffer(r.stdout, "<f4").reshape(-1, ch).copy()
    v, bed = load(dry), load(GAME / "bed.ogg") * 10 ** (BED_DB / 20)
    lead = load(GAME / "open.ogg") if kind == "open" else np.zeros((0, 2), "f4")
    at = len(lead) / sr + (.3 if kind == "open" else .5)
    if kind == "day":
        body = dur + 1.6
    else:
        body = float(np.ceil((at + dur + .15 - len(lead) / sr) / BAR) * BAR)
    n = int(body * sr)
    under = np.tile(bed, (n // len(bed) + 1, 1))[:n]
    if kind != "open":
        k = int(.4 * sr)
        under[:k] *= np.linspace(0, 1, k)[:, None]
    if kind == "day":
        under[-sr:] *= np.linspace(1, 0, sr)[:, None]
    tail = {"open": "tail", "close": "end"}.get(kind)
    out = np.concatenate([lead, under] + ([load(GAME / f"{tail}.ogg")] if tail else []))
    i = int(at * sr)
    out[i:i + len(v)] += v[:len(out) - i]
    run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-", "-af", "alimiter=limit=0.89:level=disabled",
         "-b:a", "128k", str(dst)], input=np.clip(out, -1.5, 1.5).astype("<f4").tobytes())
    return len(out) / sr


# ---------- צלילים מקוריים שנוצרים בקוד ----------
def tune(bpm, root, secs, soft, seed):
    import numpy as np
    sr, rng = 44100, np.random.default_rng(seed)

    def note(f, d):
        t = np.arange(int(sr * d)) / sr
        x = np.sin(2 * np.pi * f * t) + (.12 if soft else .35) * np.sin(2 * np.pi * f * 3.98 * t) * np.exp(-t * 14)
        return x * np.exp(-t * (1.6 if soft else 4.5)) * np.minimum(1, t / (.04 if soft else .004))
    out = np.zeros(int(sr * (secs + 4)))
    beat, scale = 60 / bpm, [0, 2, 4, 7, 9, 12, 14, 16]
    chords = [[0, 4, 7], [9, 12, 16], [5, 9, 12], [7, 11, 14]]

    def add(at, semi, d, g):
        n, i = note(root * 2 ** (semi / 12), d), int(at * sr)
        n = n[: len(out) - i]
        out[i:i + len(n)] += n * g
    motif, i = rng.integers(0, 6, 8), 3
    for b in range(int(secs / beat)):
        ch = chords[b // 4 % 4]
        if b % 2 == 0:
            add(b * beat, ch[0] - 12, 1.6, .5)
        add(b * beat, ch[b % 3], 1., .22)
        if b >= 4 and not (soft and b % 2):
            i = int(np.clip(motif[b % 8] + (b // 16 % 3) - 1, 0, 7))
            add(b * beat, scale[i] + 12, 1.4, .42)
            if not soft and b % 4 == 3:
                add((b + .5) * beat, scale[max(0, i - 1)] + 12, .8, .3)
    return (out * .5 / np.abs(out).max()).astype("<f4").tobytes()


def jingle(voice_file, dur, dst):
    """מנגינת פתיחה עולה, המשפט מעל ליווי קצבי, ואקורד סיום. הכול נוצר בקוד."""
    import numpy as np
    sr, lead, tail, beat, root = 44100, 1.5, 2., .25, 261.63
    end = lead + max(beat * 4, np.ceil((dur + .1) / (beat * 2)) * beat * 2)
    total = float(end + tail)
    out, rng = np.zeros(int(sr * (total + 1))), np.random.default_rng(5)

    def put(at, x, g):
        i = int(at * sr)
        x = x[:len(out) - i]
        out[i:i + len(x)] += x * g

    def bell(semi, d):
        t = np.arange(int(sr * d)) / sr
        f = root * 2 ** (semi / 12)
        return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 12) + .2 * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t * 4) * np.minimum(1, t / .003)

    def clap():
        t = np.arange(int(sr * .12)) / sr
        return np.convolve(rng.standard_normal(len(t)), [1, -.7], "same") * np.exp(-t * 38)
    for i, n in enumerate((12, 16, 19, 24, 19, 24)):
        put(i * beat, bell(n, 1.2), .5)
    for n in (0, 7):
        put(0, bell(n, 1.5), .4)
    chords, k = ((0, 4, 7), (5, 9, 12), (7, 11, 14), (0, 4, 7)), 0
    t0 = lead
    while t0 < end - .01:  # ליווי נמוך מתחת לדיבור
        c = chords[k // 4 % 4]
        put(t0, bell(c[0] - 12 if k % 2 == 0 else c[1 + k // 2 % 2], .8), .17)
        if k % 2:
            put(t0, clap(), .05)
        t0, k = t0 + beat, k + 1
    for i, n in enumerate((19, 24)):  # סיום
        put(end + i * beat, bell(n, 1.4), .5)
        put(end + i * beat, clap(), .3)
    for n in (0, 12, 16, 19, 24, 28):
        put(end + 2 * beat, bell(n, 1.5), .3)
    put(end + 2 * beat, clap(), .35)
    out = out[:int(sr * total)]
    out *= 1.15 / np.abs(out).max()
    out[-int(sr * .5):] *= np.linspace(1, 0, int(sr * .5))
    run(["ffmpeg", "-y", "-v", "error", "-i", str(voice_file), "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-filter_complex",
         f"[0:a]adelay={int(lead * 1000)}:all=1,apad=whole_dur={total}[v];[1:a]aformat=channel_layouts=stereo[m];[v][m]amix=2:normalize=0:duration=longest,atrim=0:{total},alimiter=limit=0.89:level=disabled",
         "-b:a", "128k", "-ar", "44100", "-ac", "2", str(dst)], input=out.astype("<f4").tobytes())
    return total


def write_tune(dst, *a):
    run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", "-", "-ac", "2", "-b:a", "128k", str(dst)], input=tune(*a))


def bed_file(name):
    p = Path(tempfile.gettempdir()) / f"radio-bed-{name}.mp3"
    if not p.exists():
        tmp = p.with_suffix(".tmp.mp3")
        write_tune(tmp, *((96, 261.6, 30, False, 11) if name == "day" else (60, 196., 30, True, 12)))
        tmp.replace(p)
    return p


SONGS = [("הקפיצה של הצפרדע", "happy", 126, 261.6, 75, False), ("רכבת קטנה", "happy", 112, 293.7, 80, False),
         ("עפיפון ברוח", "happy", 120, 329.6, 70, False), ("בועות סבון", "happy", 104, 246.9, 84, False),
         ("ירח על החלון", "calm", 66, 220., 95, True), ("גלים קטנים", "calm", 60, 196., 100, True),
         ("ענן כבשים", "calm", 63, 246.9, 90, True), ("תיבת נגינה", "musicbox", 58, 392., 300, True)]
N = "anoisesrc=r=44100:d=600:c={c}:seed={s}:a={a}"
SOUNDS = [  # שם, סוג, צבע רעש, מסנן לכל ערוץ
    ("גשם רך", "rain", "pink", .6, "highpass=f=500,lowpass=f=7000,volume='0.85+0.1*sin(2*PI*t/{p})':eval=frame", (17, 23)),
    ("גלי ים", "waves", "brown", .9, "highpass=f=60,lowpass=f=1600,volume='0.28+0.6*pow(0.5+0.5*sin(2*PI*t/{p}),2)':eval=frame", (10, 10.4)),
    ("רוח ביער", "forest", "pink", .6, "highpass=f=150,lowpass=f=900,volume='0.45+0.3*sin(2*PI*t/{p})*sin(2*PI*t/37)':eval=frame", (21, 26)),
    ("מים זורמים", "stream", "pink", .6, "highpass=f=300,lowpass=f=3000,volume='0.8+0.08*sin(2*PI*t/{p})':eval=frame", (1.7, 2.3)),
]


def starters():
    """ספריית פתיחה: 7 מנגינות קצרות, תיבת נגינה, 4 נופי צליל של 10 דקות וג'ינגל. מחזיר (מטא, נתיב) אחד אחד."""
    with tempfile.TemporaryDirectory() as d:
        for i, (title, kind, bpm, root, secs, soft) in enumerate(SONGS):
            p = Path(d) / "raw.mp3"
            write_tune(p, bpm, root, secs, soft, i + 1)
            yield {"title": title, "kind": kind}, p
        for i, (title, kind, color, amp, flt, per) in enumerate(SOUNDS):
            p = Path(d) / "raw.mp3"
            src = [x for k in (0, 1) for x in ("-f", "lavfi", "-i", N.format(c=color, s=i * 2 + k + 1, a=amp) + "," + flt.format(p=per[k]))]
            run(["ffmpeg", "-y", "-v", "error", *src, "-filter_complex", "[0:a][1:a]join=inputs=2:channel_layout=stereo,afade=t=in:d=4,afade=t=out:st=594:d=6",
                 "-b:a", "128k", str(p)])
            yield {"title": title, "kind": kind, "sound": True}, p
        p = Path(d) / "raw.mp3"
        run(["ffmpeg", "-y", "-v", "error", *[x for k, f in enumerate((523, 659, 784, 1047)) for x in ("-f", "lavfi", "-i", f"sine=f={f}:d=1.6,afade=t=out:d=1.6:curve=exp,adelay={k * 140}:all=1")],
             "-filter_complex", "amix=4:duration=longest:normalize=0,volume=0.3", str(p)])
        yield {"title": "ג'ינגל", "kind": "jingle"}, p
