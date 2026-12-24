"""השם של שושנה. ב-24/12 נבחרה באוזן הצורה שׁוֹשאנה (sho-SHA-na), וזה הכתיב בכל טקסט שנשלח להקלטה.

קטע שכבר הוקלט עם כתיב ישן לא מוקלט שוב: רק המשפטים עם השם מוקלטים, ונכנסים להקלטה הקיימת בין ההפסקות."""
import re
import subprocess

import audio
import hen
from spell import NAME, OLD

SR = hen.SR
SHORT, LONG = 24, 4  # משפט קצר מ-24 אותיות מוקלט יחד עם שכן, עד ארבע הרחבות


class Unclear(audio.AudioError):
    """לא ברור איפה המשפט יושב בהקלטה. לא מחליפים, ולא מקליטים."""


def before(text):
    """הטקסטים הישנים שמהם הקטע הזה יכול היה להיות מוקלט."""
    return [text.replace(NAME, o) for o in OLD] if NAME in text else []


def letters(t):
    return len(re.findall(r"[^\W\d_\u0591-\u05c7]", re.sub(r"\[\w+\]", "", t)))


def pieces(old, x):
    """[(מקום התחלה בטקסט, סוף, שנייה, שנייה)] של המשפטים שצריך להחליף."""
    G = hen.gaps(x)
    A = hen.align(old, G)
    strong = {p for p, _, w in hen.marks(old)[0] if w >= .5}
    end = len(x) / SR
    B = [(0, (0, G[0][1] if G and G[0][0] < .05 else 0))] + sorted((p, g) for p, g in A.items() if p in strong and g[1] < end - .05)
    B += [(len(old), (G[-1][0], end) if G and G[-1][1] > end - .05 else (end, end))]
    word = next(o for o in OLD if o in old)
    out = []
    for m in re.finditer(re.escape(word), old):
        i = max(k for k, b in enumerate(B) if b[0] <= m.start())
        j = min(k for k, b in enumerate(B) if b[0] >= m.end())
        for _ in range(LONG):
            if letters(old[B[i][0]:B[j][0]]) >= SHORT:
                break
            r = letters(old[B[j][0]:B[j + 1][0]]) if j + 1 < len(B) else 999
            l = letters(old[B[i - 1][0]:B[i][0]]) if i else 999
            if min(r, l) == 999:
                break
            i, j = (i, j + 1) if r <= l else (i - 1, j)
        if out and i < out[-1][1]:
            out[-1][1] = max(j, out[-1][1])
        else:
            out.append([i, j])
    return [(B[i][0], B[j][0], B[i][1][1], B[j][1][0]) for i, j in out]


def rms(x):
    import numpy as np
    n = SR // 50
    e = np.sqrt(np.mean(x[:len(x) // n * n].reshape(-1, n) ** 2, 1) + 1e-12)
    return float(np.sqrt(np.mean(e[e > e.max() * .15] ** 2))) if len(e) else 1e-6


def replace(old, src, dst, say):
    """say(text) מחזיר קובץ דיבור. מחזיר דוח."""
    import numpy as np
    x = hen.decode(["-i", str(src)])
    P = pieces(old, x)
    pace = (len(x) / SR - sum(b - a for a, b in hen.gaps(x))) / max(1, letters(old))  # שניות לאות
    out, last, report = [], 0, []
    H = [h[0] for h in heard(src)]
    lost = [h for h in H if not any(a - .3 <= h <= b + .1 for _, _, a, b in P)]
    empty = [round(a, 1) for _, _, a, b in P if not any(a - .3 <= h <= b + .1 for h in H)]
    report.append(f"השם בהקלטה הישנה: {len(H) - len(lost)} בתוך המשפטים, מחוץ להם {lost}, משפטים בלי זיהוי {empty}")
    G = hen.gaps(x)
    for n, (p, q, a, b) in enumerate(P):  # השם לא זוהה במשפט, אבל נשמע ממש אחריו: המשפט נגמר בהפסקה הבאה
        t = old[p:q].rstrip(" .!?…")
        near = [h for h in lost if b < h <= b + 2.5]
        if round(a, 1) in empty and near and not t.endswith(OLD) and not t.lstrip(" …").startswith(OLD):
            raise Unclear(f"{old[:30]} | {report[0]} | {t}")
        if round(a, 1) in empty and near and t.endswith(OLD):
            to = next((u for u, _ in G if u >= near[0] + .25), len(x) / SR)
            if n + 1 < len(P) and to > P[n + 1][2]:
                raise Unclear(f"{old[:30]} | {report[0]} | {t}")
            report.append(f"סוף המשפט זז מ-{b:.1f} ל-{to:.1f}: {t[-30:]}")
            P[n] = (p, q, a, to)
    word = next(o for o in OLD if o in old)
    for p, q, a, b in P:
        t = re.sub(r"^[\s…]+|[\s…]+$", "", old[p:q]).replace(word, NAME)
        inner = sum(min(b, v) - max(a, u) for u, v in hen.gaps(x) if u >= a and v <= b)
        # עמרי לא קורא בקצב אחיד, ולכן הטווח רחב
        fit = (b - a - inner) / max(.1, letters(old[p:q]) * pace)
        if not .55 < fit < 1.8:
            raise Unclear(f"המקום של המשפט בהקלטה לא ברור ({fit:.2f}): {t[:60]}")
        y = hen.decode(["-i", str(say(t))])
        g = hen.gaps(y)
        s = g[0][1] if g and g[0][0] < .05 else 0
        e = g[-1][0] if g and g[-1][1] > len(y) / SR - .05 else len(y) / SR
        y = y[max(0, int((s - .03) * SR)):int((e + .06) * SR)].copy()
        i, j = max(last, int((a - .03) * SR)), min(len(x), int((b + .06) * SR))
        y *= min(2, max(.5, rms(x[i:j]) / rms(y)))
        f = min(len(y) // 4, SR // 100)
        y[:f] *= np.linspace(0, 1, f)
        y[-f:] *= np.linspace(1, 0, f)
        keep = x[last:i].copy()
        if len(keep) > f:
            keep[-f:] *= np.linspace(1, 0, f)
        out += [keep, y]
        last = j
        report.append(f"{a:.1f}-{b:.1f} ({fit:.2f}) → {len(y) / SR:.1f} שנ׳: {t}")
    z = np.concatenate(out + [x[last:]])
    audio.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ac", "2", "-af", "alimiter=limit=0.89:level=disabled",
               "-b:a", "192k", str(dst)], input=z.astype("<f4").tobytes())
    return report


# ---------- בדיקת ההגייה ----------
def heard(path):
    """מודד כל ש-תנועה-ש-A-נ-A בהקלטה: [(שנייה, F1 של התנועה הראשונה, אורך SHA, גובה SHA, גובה NA, תקין?)]"""
    import numpy as np

    def load(sr):
        r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ar", str(sr), "-ac", "1", "-"], capture_output=True, check=True)
        return np.pad(np.frombuffer(r.stdout, "<f4"), (sr // 10, sr))  # שוליים, כדי שהחלונות לא ייגמרו באמצע
    x, z, sr, H = load(22050), load(11025), 22050, 110
    F = np.lib.stride_tricks.sliding_window_view(x, 400)[::H]
    S = np.concatenate([np.abs(np.fft.rfft(F[i:i + 4000] * np.hanning(400), 512)) ** 2 for i in range(0, len(F), 4000)])
    f = np.fft.rfftfreq(512, 1 / sr)
    m, l, h = (10 * np.log10(S[:, (f >= a) & (f < b)].sum(1) + 1e-9) for a, b in ((500, 1800), (80, 400), (2500, 9000)))
    top = np.percentile(np.maximum(m, l), 95)
    d = np.flatnonzero(np.diff(np.r_[0, ((h > m + 4) & (h > top - 35)).astype(int), 0]))
    R = [(a, b) for a, b in zip(d[::2], d[1::2]) if b - a >= 6]

    def pitch(k):
        w = x[max(0, k * H - 312):k * H + 712]
        if len(w) < 1024:
            return 0
        w = w - w.mean()
        c = np.correlate(w, w, "full")[len(w) - 1:]
        q = c[55:276] / (c[0] + 1e-9) * len(w) / (len(w) - np.arange(55, 276))
        k = int(np.argmax(q))
        return sr / (k + 55) if q[k] > .5 else 0

    def top_pitch(a, b):
        v = [p for p in map(pitch, range(a, max(b, a + 1), 2)) if p]
        return float(np.percentile(v, 80)) if v else 0

    def f1(t):
        c = int(t * 11025)
        w = z[c - 165:c + 165]
        w = np.append(w[0], w[1:] - .95 * w[:-1]) * np.hamming(len(w))
        r = np.correlate(w, w, "full")[len(w) - 1:][:13]
        a = np.linalg.solve(r[np.abs(np.subtract.outer(np.arange(12), np.arange(12)))] + np.eye(12) * r[0] * 1e-6, r[1:])
        p = np.roots(np.r_[1, -a])
        p = p[p.imag > 0]
        fr, bw = np.angle(p) * 11025 / 2 / np.pi, -np.log(np.abs(p)) * 11025 / np.pi
        v = sorted(u for u, b in zip(fr, bw) if u > 200 and b < 500)
        return v[0] if v else 0
    out = []
    for (a, b), (c, e) in zip(R, R[1:]):
        if not (8 <= c - b <= 22 and m[b:c].max() > top - 22) or e + 30 > len(m):  # התנועה הראשונה קצרה. ב"שלוש" היא ארוכה
            continue
        pk, i = m[e:e + 10].max(), e + 6
        while i < e + 45 and m[i] > pk - 6:
            i += 1
        low = i + int(np.argmin(m[i:i + 30]))  # הנ
        j = low
        while j < min(i + 70, len(m) - 1) and m[j] < m[low] + 5:
            j += 1
        if pk < top - 12 or not 30 <= (i - e) * 5 <= 200 or (j - i) * 5 < 25 or l[i:low + 1].max() < top - 25:
            continue
        o = float(np.median([f1((b + (c - b) * k) * H / sr) for k in (.35, .5, .65)]))
        p1, p2 = top_pitch(e, i), top_pitch(j, j + 16) if (j - i) * 5 < 200 else 0
        ms = (i - e) * 5
        out.append((float(round(a * H / sr - .1, 2)), round(o), int(ms), round(p1), round(p2), not bool(o < 335 or ms <= 80 and p2 > p1 + 15)))
    return out
