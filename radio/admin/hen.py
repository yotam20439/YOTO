"""שושנה התרנגולת: מוסיף קרקורים להפסקות בהקלטה קיימת של עמרי, בלי להקליט אותו שוב.

הרקע ידוע (אותו קובץ ואותה עוצמה), ולכן אפשר להחסיר אותו, למצוא את ההפסקות בדיבור, להתאים אותן לסימני הפיסוק,
להרחיב את ההפסקה הנכונה ולערבב רקע חדש ורציף.
"""
import json
import os
import re
import subprocess
from pathlib import Path

import audio
import spell

SR, VER = 44100, 3
SOUNDS = json.loads(os.getenv("HEN_SOUNDS", "{}"))  # {מצב רוח: כתובת של קובץ קול}. נשמר ב-R2 בפעם הראשונה
SEED = json.loads((Path(__file__).parent / "seed" / "hen.json").read_text("utf-8"))
LINES = {k: [[spell.fix(a), m] for a, m in v] for k, v in SEED["lines"].items()}


def decode(args, stereo=False):
    import numpy as np
    r = subprocess.run(["ffmpeg", "-v", "error", *args, "-f", "f32le", "-ar", str(SR), "-ac", "2" if stereo else "1", "-"], capture_output=True)
    if r.returncode:
        raise audio.AudioError(r.stderr.decode("utf-8", "ignore")[-300:])
    x = np.frombuffer(r.stdout, "<f4").astype("f4")
    return x.reshape(-1, 2) if stereo else x


def bed_track(name, total, stereo=False):
    return decode(["-stream_loop", "-1", "-i", str(audio.bed_file(name)), "-t", f"{total}", "-af",
                   f"volume=-20dB,afade=t=in:d=0.4,afade=t=out:st={total - 1}:d=1"], stereo)


def marks(text):
    """סימני פיסוק: (מקום בטקסט, כמה דיבור לפניו, כמה הפסקה צפויה)."""
    out, u, i = [], 0., 0
    for m in re.finditer(r"\[\w+\]|[…!?.,:]+[\"”]?(?:\s*…)?|[^\W\d_\u0591-\u05c7]|\d", text):
        t = m[0]
        if t[0] == "[":
            u += 12 if t == "[laughs]" else 0
        elif t[0] in "…!?.,:":
            out.append((m.end(), u, .9 if "…" in t else .5 if re.search(r"[!?.]", t) else .2))
        else:
            u += 1
    return out, u


def gaps(x):
    """הפסקות בדיבור: (התחלה, סוף) בשניות."""
    import numpy as np
    n = SR // 100
    e = np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, 1) + 1e-12)
    e = 20 * np.log10(np.convolve(e, np.ones(5) / 5, "same"))
    top, floor = np.percentile(e, 90), np.percentile(e, 3)
    quiet = np.append(e < max(top - 26, min(floor + 7, top - 14)), False)
    out, s = [], None
    for i, q in enumerate(quiet):
        if q and s is None:
            s = i
        elif not q and s is not None:
            if i - s >= 16:
                out.append((s / 100, i / 100))
            s = None
    if s is not None and len(quiet) - 1 - s >= 16:
        out.append((s / 100, len(x) / SR))
    return out


def align(text, G):
    """מתאים סימני פיסוק להפסקות לפי הסדר. מחזיר {מקום בטקסט: הפסקה}."""
    P, U = marks(text)
    lead = G[0][1] if G and G[0][0] < .05 else 0
    g = [x for x in G if x[0] >= .05]
    speech, spoken, last = [], 0., lead
    for a, b in g:
        spoken += a - last
        speech.append(spoken)
        last = b
    if not spoken:
        return {}
    k = spoken / U  # שניות לאות
    best = {(-1, -1): (0., None)}
    for j, (_, u, w) in enumerate(P):
        for i, s in enumerate(speech):
            c = None
            for (pj, pi), (v, _) in best.items():
                if pj >= j or pi >= i or (pj >= 0 and (j - pj > 7 or i - pi > 7)) or (pj < 0 and (j > 6 or i > 6)):
                    continue
                want, got = (u - (P[pj][1] if pj >= 0 else 0)) * k, s - (speech[pi] if pi >= 0 else 0)
                d = g[i][1] - g[i][0]
                n = v + 1.2 + min(d, 1.6) * w * 2 - (want - got) ** 2 / (.05 + .12 * want + .05 * want ** 2) - .5 * sum(P[q][2] for q in range(pj + 1, j)) - .35 * sum(min(g[q][1] - g[q][0], 1.5) for q in range(pi + 1, i))
                if c is None or n > c[0]:
                    c = (n, (pj, pi))
            if c:
                best[(j, i)] = c
    end = max((x for x in best if x[0] >= len(P) - 3), key=lambda x: best[x][0] - 3 * (len(P) - 1 - x[0]) - 2 * (len(speech) - 1 - x[1]), default=None)
    out = {}
    while end and end != (-1, -1):
        out[P[end[0]][0]] = g[end[1]]
        end = best[end][1]
    return out


def places(text, lines):
    """[(מקום, מצב רוח)] לפי העוגנים. עוגן = סוף המשפט שלפני התגובה."""
    P, _ = marks(text)
    out = []
    for anchor, mood in lines:
        i = text.find(anchor)
        if i >= 0:
            at = i + len(anchor)
            p = next((m[0] for m in P if m[0] >= at), None)
            if p:
                out.append((p, mood))
    return out


def undress(src, dst, bed="day"):
    """מוציא את הרקע הישן מקטע שכבר הוקלט, ומשאיר רק את הדיבור. בלי להקליט שוב."""
    x = decode(["-i", str(src)])
    b = bed_track(bed, audio.probe(src))[:len(x)]
    x[:len(b)] -= b
    x = x[int(.45 * SR):max(int(.45 * SR), len(x) - int(1.05 * SR))]
    audio.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ac", "2", "-b:a", "192k", str(dst)], input=x.tobytes())


def compose(src, bed, text, lines, sounds, dst, level=.7, dry=False):
    """dry: src הוא הדיבור לבדו, והרקע מתווסף בסוף. sounds: {מצב רוח: קובץ}. מחזיר (משך, דוח)."""
    import numpy as np
    x = decode(["-i", str(src)])
    total = len(x) / SR
    if bed and not dry:
        b = bed_track(bed, audio.probe(src))[:len(x)]
        x[:len(b)] -= b
    A, cut, report = align(text, gaps(x)), [], []
    for pos, mood in places(text, lines):
        g = A.get(pos)
        report.append(f"{text[max(0, pos - 14):pos]}|{mood}|" + (f"{g[0]:.1f}-{g[1]:.1f}" if g else "לא נמצא"))
        if g:
            cut.append((min(g[0] + .12, (g[0] + g[1]) / 2), g, mood))
    if not cut:
        return None, report
    parts, last = [], 0
    ref = np.sqrt(np.mean(x[np.abs(x) > .02] ** 2))
    for at, g, mood in sorted(cut):
        h = decode(["-i", str(sounds[mood])])
        loud = np.abs(h) > .02
        h = h * min(4, level * ref / (np.sqrt(np.mean(h[loud] ** 2)) if loud.any() else 1))
        i = int(at * SR)
        rest = max(0, g[1] - at)  # מה שנשאר מההפסקה המקורית
        parts += [x[last:i], h, np.zeros(int(SR * max(0, .3 - rest)), "f4")]
        # ההפסקה המקורית נבלעת בקרקור, חוץ מ-0.3 שניות לפני שעמרי ממשיך
        last = int((g[1] - min(rest, .3)) * SR)
    y = np.concatenate(parts + [x[last:]])
    if dry:
        tmp = Path(dst).with_suffix(".dry.mp3")
        audio.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ac", "2", "-af", "alimiter=limit=0.89:level=disabled",
                   "-b:a", "192k", str(tmp)], input=y.astype("<f4").tobytes())
        return audio.mix(tmp, dst, bed), report
    total = len(y) / SR
    out = np.repeat(y[:, None], 2, 1)
    if bed:
        b = bed_track(bed, total, True)[:len(out)]
        out[:len(b)] += b
    audio.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", "-af", "alimiter=limit=0.89:level=disabled",
               "-b:a", "128k", str(dst)], input=np.clip(out, -1.5, 1.5).astype("<f4").tobytes())
    return total, report
