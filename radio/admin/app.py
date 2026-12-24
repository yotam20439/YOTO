"""פאנל הניהול של הרדיו (Railway). מעלה ל-R2 בלבד; השידור עצמו רץ ב-VPS."""
import asyncio
import hashlib
import html
import json
import logging
import os
import secrets
import tempfile
import threading
import time
import uuid
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import quote

import httpx
from fastapi import Body, Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, Response
from fastapi.security import HTTPBasic, HTTPBasicCredentials

import audio
import greetings
import hen
import name
import planner
import spell
from store import State, open_store

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(message)s")
logging.getLogger("httpx").setLevel(logging.WARNING)
log = logging.getLogger("radio.admin")
HERE = Path(__file__).parent
USER, PASSWORD = os.getenv("ADMIN_USERNAME", "admin"), os.getenv("ADMIN_PASSWORD", "")
RADIO_URL = os.getenv("RADIO_URL", "https://radio.myostudio.net").rstrip("/")
CONTROL_TOKEN = os.getenv("CONTROL_TOKEN", "")
LEAD = float(os.getenv("PLAY_NOW_LEAD", "165"))
TTS_MAX = int(os.getenv("TTS_MAX_CREDITS", "0"))  # תקרת קרדיטים מצטברת. מעבר לה לא נשלח כלום ל-ElevenLabs
MAX_BYTES = int(os.getenv("MAX_UPLOAD_MB", "80")) * 1024 * 1024
PREFIX = {"happy": "day", "shabbat": "day", "podcast": "day", "calm": "night", "rain": "night", "waves": "night",
          "forest": "night", "stream": "night", "musicbox": "night", "jingle": "jingles", "birthday": "jingles"}
if len(PASSWORD) < 12:
    raise SystemExit("צריך להגדיר ADMIN_PASSWORD באורך 12 תווים לפחות")


class Budget(audio.AudioError):
    pass


GAME_BEDS = ("day", "open", "close")  # המנגינה של התחנה


def bed_of(ref, bed):
    """פתיח וסגיר של תוכנית מקבלים את המוזיקה בעוצמה מלאה לפני הדיבור או אחריו."""
    return ("open" if "-open" in ref else "close") if ref.startswith("sh-") and bed == "day" else bed


def rank(item):
    """ג'ינגלים קודם, ואז לפי סדר השידור."""
    return 0 if item[1].startswith("jingle-") else 1


class Radio:
    def __init__(self):
        self.state = State(open_store())
        self.plan, self.busy, self.tts_error, self.changed, self.rebeds = [], "", "", set(), {}
        self.plan = planner.parse((self.state.store.get("radio/plan/plan.txt") or b"").decode())
        self.hen_at, self.unclear = 0, set()
        self.stop, self.wake, self.retry_at = threading.Event(), threading.Event(), 0
        self.voice_lock, self.hens = threading.Lock(), {}

    def touch(self, *refs):
        self.changed.update(refs)
        self.state.save()
        self.wake.set()

    def make_voice(self, text, bed):
        key, dry = audio.voice_key(text, bed), audio.dry_key(text)
        with self.voice_lock:
            D = self.state.d
            v = D["voice"].get(key)
            if not v:
                with tempfile.TemporaryDirectory() as d:
                    raw, p = Path(d) / "dry.mp3", Path(d) / "v.mp3"
                    if dry in D.setdefault("dry", {}):
                        raw.write_bytes(self.state.store.get(dry))
                    elif bed in GAME_BEDS and audio.old_key(text) in D["voice"]:  # הוקלט עם הרקע הישן: רק מחליפים מוזיקה
                        p.write_bytes(self.state.store.get(audio.old_key(text)))
                        hen.undress(p, raw)
                        self.keep_dry(dry, raw)
                    elif not self.rename(text, dry, raw, bed):
                        self.record(text, dry, raw)
                    dur = audio.mix(raw, p, bed)
                    self.state.store.put_file(key, p)
                with self.state.lock:
                    D["voice"][key] = v = dur
                    self.state.save(replan=False)
        return key, v

    def rename(self, text, dry, raw, bed):
        """קטע שהוקלט עם הכתיב הישן של שושנה: מקליטים רק את המשפטים שבהם השם מופיע."""
        D = self.state.d
        for t in name.before(text):  # קטעי הערב נשמרו רק עם המוזיקה שלהם: קודם מוציאים אותה
            k = audio.voice_key(t, bed)
            if bed not in GAME_BEDS and k in D["voice"] and audio.dry_key(t) not in D["dry"]:
                p, q = raw.with_name("mix.mp3"), raw.with_name("bare.mp3")
                p.write_bytes(self.state.store.get(k))
                hen.undress(p, q, bed)
                self.keep_dry(audio.dry_key(t), q)
        old = next((t for t in name.before(text) if audio.dry_key(t) in D["dry"]), None)
        if not old:
            return False
        src = raw.with_name("old.mp3")
        src.write_bytes(self.state.store.get(audio.dry_key(old)))

        def say(t):
            key, p = audio.dry_key(t), raw.with_name(hashlib.sha256(t.encode()).hexdigest()[:12] + ".mp3")
            if key in D["dry"]:
                p.write_bytes(self.state.store.get(key))
                return p
            for again in (True, False):
                self.record(t, key, p)
                h = name.heard(p)
                log.info("השם: %s", h)
                if all(x[-1] for x in h):
                    break
                if again:
                    log.info("ההגייה לא טובה, מקליט שוב")
            return p
        for line in name.replace(old, src, raw, say):
            log.info("הוחלף: %s", line)
        self.keep_dry(dry, raw)
        return True

    def keep_dry(self, dry, raw):
        self.state.store.put_file(dry, raw)
        with self.state.lock:
            self.state.d["dry"][dry] = 1
            self.state.save(replan=False)

    def record(self, text, dry, raw):
        """הקלטה חדשה, בתוך התקרה. הדיבור נשמר מיד, לפני הערבוב, כדי שלא ישולם פעמיים."""
        S = self.state.d["settings"]
        used, rate = S.get("tts_credits", 0), S.get("tts_rate", 1)  # קרדיטים לתו, לפי ההקלטה הקודמת
        if audio.PROVIDER == "elevenlabs" and used + len(text) * rate > TTS_MAX:
            raise Budget(f"הקריינות הגיעה לתקרה שקבענו ({used} מתוך {TTS_MAX} קרדיטים). מה שכבר הוקלט ממשיך להתנגן.")
        dur = audio.speak(text, raw)
        if audio.PROVIDER == "elevenlabs":
            c = audio.cost["last"]
            with self.state.lock:
                S.update(tts_credits=used + c, tts_rate=c / len(text))
            log.info("הוקלט: %d תווים, %d קרדיטים, %d שניות. סך הכול %d", len(text), c, dur, used + c)
        self.keep_dry(dry, raw)

    def hen_key(self, base, text, ref):
        S = self.state.d["settings"].get("hen", {})
        L = [x for x in hen.LINES.get(ref, []) if x[0] in text and x[1] in S]
        if not L:
            return None, L
        h = hashlib.sha256(json.dumps([base, L, [S[m] for _, m in L], hen.VER], ensure_ascii=False).encode()).hexdigest()[:24]
        return f"radio/cache/{h}.mp3", L

    def hen_sounds(self):
        """מוריד פעם אחת את הקרקורים של שושנה ושומר אותם ב-R2."""
        S = self.state.d["settings"].setdefault("hen", {})
        for mood, url in hen.SOUNDS.items():
            key = f"radio/hen/{mood}-" + hashlib.sha256(url.split("?")[0].encode()).hexdigest()[:12] + ".mp3"
            if S.get(mood) == key:
                continue
            with tempfile.TemporaryDirectory() as d:
                raw, out = Path(d) / "r", Path(d) / "h.mp3"
                r = httpx.get(url, timeout=60, follow_redirects=True)
                r.raise_for_status()
                raw.write_bytes(r.content)
                dur = audio.master(raw, out, fade=.08)
                self.state.store.put_file(key, out)
            with self.state.lock:
                S[mood] = key
                self.state.save(replan=False)
            log.info("קרקור חדש לשושנה: %s, %.1f שניות", mood, dur)

    def add_hen(self, base, text, bed, ref):
        key, L = self.hen_key(base, text, ref)
        with tempfile.TemporaryDirectory() as d:
            def fetch(k, n):
                p = Path(d) / n
                p.write_bytes(self.state.store.get(k))
                return p
            sounds = {m: fetch(self.state.d["settings"]["hen"][m], f"hen-{m}.mp3") for m in {m for _, m in L}}
            out = Path(d) / "o.mp3"
            dry = bed in GAME_BEDS  # base הוא הקובץ המעורבב, והקרקור נכנס לדיבור לבדו
            dur, report = hen.compose(fetch(audio.dry_key(text) if dry else base, "talk.mp3"), bed, text, L, sounds, out, .4 if bed == "calm" else .7, dry)
            log.info("שושנה ב-%s: %s", ref, " ; ".join(report))
            if dur:
                self.state.store.put_file(key, out)
        with self.state.lock:
            self.state.d["voice"][key] = dur or 0  # 0 = לא נמצא מקום, משדרים את המקור
            self.state.save(replan=False)

    def publish(self):
        """בונה את הלוח מהקריינות שכבר קיימת ומחזיר מה חסר."""
        missing, self.hens, self.rebeds = {}, {}, {}
        with self.state.lock:
            def say(text, bed, ref):
                bed = bed_of(ref, bed)
                key = audio.voice_key(text, bed)
                if key not in self.state.d["voice"] and bed in GAME_BEDS and audio.old_key(text) in self.state.d["voice"]:
                    self.rebeds[(text, bed)] = ref  # עד שהרקע מוחלף, הגרסה הישנה ממשיכה להתנגן
                    old = audio.old_key(text)
                    hk, _ = self.hen_key(old, text, ref)
                    k = hk if self.state.d["voice"].get(hk) else old
                    return k, self.state.d["voice"][k]
                if key in self.state.d["voice"]:
                    hk, _ = self.hen_key(key, text, ref)
                    if hk and hk not in self.state.d["voice"]:
                        self.hens[ref] = (key, text, bed, ref)
                    elif hk and self.state.d["voice"][hk]:
                        return hk, self.state.d["voice"][hk]
                    return key, self.state.d["voice"][key]
                missing[(text, bed)] = ref
                for t in name.before(text):  # עד שההגייה מתוקנת, ההקלטה הישנה ממשיכה להתנגן
                    k = audio.voice_key(t, bed)
                    if k in self.state.d["voice"]:
                        return k, self.state.d["voice"][k]
            changed, self.changed = self.changed, set()
            self.plan = planner.replan(self.state.d, self.plan, time.time(), say, changed)
            text = planner.dump(self.plan)
        self.state.store.put_text("radio/plan/plan.txt", text)
        # מקליטים לבד רק ג'ינגלים, ברכות ותסריטים שסומנו auto. התסריטים הישנים לא מוציאים קרדיטים
        auto = {s["id"] for s in self.state.d["scripts"] if s.get("auto") or s["role"] == "jingle"} | {g["id"] for g in self.state.d["greetings"]}
        missing = {k: r for k, r in missing.items() if r in auto}
        for s in self.state.d["scripts"]:  # קטעים שאושרו מוקלטים מראש, גם אם הם עוד לא בלוח של השבוע
            if s.get("ok") and s["approved"] and not s.get("recording") and audio.voice_key(s["text"], bed_of(s["id"], "day")) not in self.state.d["voice"]:
                missing.setdefault((s["text"], bed_of(s["id"], "day")), s["id"])
        log.info("לוח השידורים עודכן: %d פריטים, %d קריינויות להקלטה", len(self.plan), len(missing))
        return missing

    def play_now(self, m):
        """בודק שיר באוויר: נכנס ללוח, וה-VPS מושך את הלוח כל שתי דקות. אז מדלגים אליו."""
        with self.state.lock:
            now = time.time()
            at = now + LEAD
            self.plan = planner.play_now(self.plan, m, now, at)
            self.state.store.put_text("radio/plan/plan.txt", planner.dump(self.plan))
        t = threading.Timer(LEAD + 5, self.jump, (m["title"], at))
        t.daemon = True
        t.start()

    def jump(self, title, at):
        try:
            s = httpx.get(f"{RADIO_URL}/status-json.xsl", timeout=5).json()["icestats"].get("source")
            s = s[0] if isinstance(s, list) else s
            if title not in (s or {}).get("title", ""):  # אם השיר כבר התחיל לבד, לא מדלגים עליו
                httpx.post(f"{RADIO_URL}/control/skip", params={"to": f"{at:.2f}"}, headers={"X-Radio-Token": CONTROL_TOKEN}, timeout=5).raise_for_status()
        except Exception as e:
            log.warning("הדילוג לשיר נכשל: %s", e)

    def expire(self):
        """ברכות נמחקות יומיים אחרי השידור, כולל הקול. לא שומרים שמות של ילדים לשווא."""
        limit = (datetime.now(planner.TZ).date() - timedelta(days=2)).isoformat()
        for g in [g for g in self.state.d["greetings"] if g["date"] < limit]:
            self.drop_greeting(g)

    def drop_greeting(self, g):
        with self.state.lock:
            self.state.d["greetings"].remove(g)
            for t in greetings.texts(g):
                for key in (audio.voice_key(t, "day"), audio.old_key(t)):
                    if self.state.d["voice"].pop(key, None):
                        self.state.store.delete(key)
                if self.state.d.get("dry", {}).pop(audio.dry_key(t), None):
                    self.state.store.delete(audio.dry_key(t))
        self.touch()

    def starters(self):
        self.busy = "מכין מוזיקה וצלילי פתיחה"
        for meta, raw in audio.starters():
            if self.stop.is_set():
                return
            if any(m["title"] == meta["title"] for m in self.state.d["media"]):
                continue  # הפעלה קודמת נקטעה באמצע
            self.add_media(raw, meta["kind"], meta["title"], "", "נוצר בקוד עבור התחנה, ללא זכויות צד שלישי", fade=0 if meta.get("sound") else 1.2)
        with self.state.lock:
            self.state.d["settings"]["starters"] = True
            self.touch()

    def pack(self):
        """מוריד פעם אחת את חבילת השירים ברישיון CC BY מהאתר של היוצר."""
        P = json.loads((HERE / "seed" / "music.json").read_text("utf-8"))
        fails = 0
        for kind in ("calm", "happy"):
            for title in P[kind]:
                done = self.state.d["settings"].setdefault("pack", [])
                if self.stop.is_set() or fails > 5:
                    return
                if title in done:
                    continue
                try:
                    with tempfile.TemporaryDirectory() as d:
                        f, n = Path(d) / "s.mp3", 0
                        with httpx.stream("GET", P["base"] + quote(title + ".mp3"), timeout=60, follow_redirects=True) as x, open(f, "wb") as o:
                            x.raise_for_status()
                            for b in x.iter_bytes():
                                n += len(b)
                                if n > MAX_BYTES:
                                    raise audio.AudioError("גדול מדי")
                                o.write(b)
                        self.add_media(f, kind, title, P["artist"], P["license"])
                    fails = 0
                except Exception as e:
                    fails += 1
                    log.warning("השיר %s לא ירד: %s", title, e)
                    if not (isinstance(e, httpx.HTTPStatusError) and e.response.status_code == 404):
                        continue  # תקלה זמנית: ננסה שוב בהפעלה הבאה
                with self.state.lock:
                    done.append(title)
                    self.state.save(replan=False)
                log.info("חבילת השירים: %d מתוך %d", len(done), len(P["calm"]) + len(P["happy"]))
                self.stop.wait(1)
        with self.state.lock:  # הצפצופים שנוצרו בקוד היו רק לפתיחה
            if sum(m["artist"] == P["artist"] and m["kind"] == "happy" for m in self.state.d["media"]) >= 20:
                old = [m for m in self.state.d["media"] if m["kind"] == "happy" and m["title"] in {x[0] for x in audio.SONGS}]
                for m in old:
                    self.state.d["media"].remove(m)
                if old:
                    self.touch()

    def add_media(self, raw, kind, title, artist, license, fade=1.2):
        id = uuid.uuid4().hex[:12]
        key = f"radio/{PREFIX[kind]}/{id}.mp3"
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "o.mp3"
            dur = audio.master(raw, out, fade)
            self.state.store.put_file(key, out)
        with self.state.lock:
            self.state.d["media"].append({"id": id, "key": key, "dur": dur, "kind": kind, "title": title, "artist": artist, "license": license})
            self.touch()
        return id

    def worker(self):
        seen, built = -1, 0
        while not self.stop.is_set():
            try:
                if not self.state.d["settings"].get("starters"):
                    self.starters()
                self.expire()
                self.hen_sounds()
                if seen != self.state.version or time.time() - built > 43200 or (self.retry_at and time.time() > self.retry_at):
                    seen, built, self.retry_at, self.busy = self.state.version, time.time(), 0, "מעדכן את לוח השידורים"
                    missing = self.publish()
                    if missing and audio.PROVIDER != "off":
                        self.tts_error = ""
                        for i, ((text, bed), _) in enumerate(sorted(missing.items(), key=rank)):
                            if text in self.unclear:
                                continue
                            if self.stop.is_set():
                                return
                            self.busy = f"מקליט קריינות {i + 1} מתוך {len(missing)}"
                            try:
                                self.make_voice(text, bed)
                            except Budget as e:
                                self.tts_error = str(e)
                                break
                            except name.Unclear as e:
                                log.warning("לא הוחלף: %s", e)
                                self.unclear.add(text)
                            except audio.AudioError as e:
                                self.tts_error, self.retry_at = str(e), time.time() + 900
                                log.warning("קריינות: %s", e)
                                break
                        if any(t not in self.unclear for t, _ in self.publish()) and not self.tts_error:  # קטע שהוקלט פותח קטעים שתלויים בו (המשך הבוקר, תשובה לחידה)
                            seen = -1
            except Exception:
                log.exception("העדכון נכשל, מנסה שוב בעוד דקה")
                seen = -1
                self.busy = "העדכון נכשל, מנסה שוב"
                self.stop.wait(60)
                continue
            try:
                if self.rebeds:
                    for (text, bed), ref in list(self.rebeds.items()):
                        self.busy = "מחליף את מוזיקת הרקע"
                        self.make_voice(text, bed)
                        self.changed.add(ref)
                    log.info("רקע חדש ל-%d קטעים", len(self.rebeds))
                    self.publish()
            except Exception as e:
                self.rebeds = {}
                log.warning("החלפת הרקע: %s", e)
            try:
                if self.hens and audio.PROVIDER != "off" and time.time() > self.hen_at:
                    for x in list(self.hens.values()):
                        self.busy = "מוסיף את שושנה"
                        self.add_hen(*x)
                        self.changed.add(x[3])
                    self.publish()
            except Exception as e:
                self.tts_error, self.hen_at = str(e), time.time() + 1800
                log.warning("שושנה: %s", e)
            self.busy = ""
            self.wake.wait(30)
            self.wake.clear()
            self.stop.wait(2)  # מאחד כמה שינויים רצופים לעדכון אחד


R: Radio = None


@asynccontextmanager
async def life(app):
    global R
    R = Radio()
    t = threading.Thread(target=R.worker, daemon=True)
    t.start()
    if os.getenv("MUSIC_PACK") == "1":
        threading.Thread(target=R.pack, daemon=True).start()
    yield
    R.stop.set()
    R.wake.set()


app = FastAPI(title="Myostudio Radio", lifespan=life, docs_url=None, redoc_url=None, openapi_url=None)
basic = HTTPBasic()


@app.middleware("http")
async def headers(req: Request, call_next):
    if int(req.headers.get("content-length") or 0) > MAX_BYTES + 100_000:
        return JSONResponse({"detail": "הקובץ גדול מדי"}, 413)
    r = await call_next(req)
    r.headers.update({"X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store"})
    return r


async def auth(req: Request, c: HTTPBasicCredentials = Depends(basic)):
    ok = secrets.compare_digest(c.username.encode(), USER.encode()) & secrets.compare_digest(c.password.encode(), PASSWORD.encode())
    if not ok:
        await asyncio.sleep(1)
        raise HTTPException(401, headers={"WWW-Authenticate": 'Basic realm="Radio"'})
    if req.method != "GET" and req.headers.get("x-radio") != "1":  # חוסם שליחה מאתר זר
        raise HTTPException(403)


A = [Depends(auth)]


def bad(e, code=400):
    raise HTTPException(code, str(e))


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/credits", response_class=HTMLResponse)
def credits():
    """עמוד ציבורי: הקרדיט שרישיון CC BY דורש, לכל שיר כזה שבספרייה."""
    e = html.escape
    with R.state.lock:
        L = sorted({(m["title"], m["artist"], m["license"]) for m in R.state.d["media"] if m["license"].upper().startswith("CC BY")})
    rows = "".join(f'<li><b dir="ltr">{e(t)}</b><span dir="ltr">{e(a)}. {e(l)}</span></li>' for t, a, l in L)
    return (HERE / "static" / "credits.html").read_text("utf-8").replace("<!--rows-->", rows)


@app.get("/", response_class=HTMLResponse, dependencies=A)
def page():
    return (HERE / "static/index.html").read_text("utf-8")


@app.get("/static/{name}")
def static(name: str):
    """עיצוב ואייקונים בלבד, בלי מידע פרטי."""
    if name not in ("style.css", "art.js"):
        raise HTTPException(404)
    return FileResponse(HERE / "static" / name)


@app.get("/api/state", dependencies=A)
async def get_state():
    live = {"online": False, "listeners": 0, "title": ""}
    try:
        async with httpx.AsyncClient(timeout=4) as c:
            s = (await c.get(f"{RADIO_URL}/status-json.xsl")).json()["icestats"].get("source")
        s = s[0] if isinstance(s, list) else s
        if s:
            live = {"online": True, "listeners": s.get("listeners", 0), "title": s.get("title", "")}
    except Exception:
        pass
    now = time.time()
    with R.state.lock:
        d = R.state.d
        return {"scripts": d["scripts"], "media": d["media"], "greetings": d["greetings"], "settings": d["settings"], "live": live,
                "busy": R.busy, "tts": audio.PROVIDER, "tts_error": R.tts_error, "stream": f"{RADIO_URL}/kids.mp3", "skip": bool(CONTROL_TOKEN),
                "templates": {k: {"name": v[0], "fields": v[1]} for k, v in greetings.T.items()},
                "plan": [{k: x[k] for k in ("at", "dur", "title", "kind")} for x in R.plan if x["at"] + x["dur"] > now and x["at"] < now + 86400]}


@app.get("/api/talk/{day}", dependencies=A)
def talk(day: str):
    """כל מה שנאמר ביום אחד, לפי סדר השידור, כל קטע פעם אחת. רק מה שכבר מוקלט, ולכן לא עולה קרדיטים."""
    out, seen = [], set()
    with R.state.lock:
        for x in R.plan:
            if x["key"].startswith("radio/cache/") and x["key"] not in seen and datetime.fromtimestamp(x["at"], planner.TZ).date().isoformat() == day:
                seen.add(x["key"])
                out.append({"at": x["at"], "dur": x["dur"], "title": x["title"], "kind": x["kind"], "clip": x["key"].split("/")[-1]})
    return out


@app.get("/api/clip/{name}", dependencies=A)
def clip(name: str):
    key = "radio/cache/" + name
    with R.state.lock:
        if all(x["key"] != key for x in R.plan):
            bad("לא נמצא", 404)
    return Response(R.state.store.get(key), media_type="audio/mpeg")


@app.post("/api/scripts/{id}", dependencies=A)
def edit_script(id: str, b: dict = Body()):
    with R.state.lock:
        s = R.state.find("scripts", id) or bad("לא נמצא", 404)
        for f in ("text", "answer"):
            if f in b and f in s:
                v = spell.fix(str(b[f]).strip())
                if not 1 <= len(v) <= 3000:
                    bad("אורך הטקסט לא תקין")
                if s[f] != v:
                    s[f], s["auto"] = v, True  # תסריט שנערך בפאנל מוקלט לבד, בתוך התקרה
        if type(b.get("approved")) is bool:
            if b["approved"] and not s["approved"]:
                s["auto"] = True
            s["approved"] = b["approved"]
        if b.get("remove_recording") and s.get("recording"):
            R.state.store.delete(s.pop("recording")["key"])
        R.touch(id)
    return {"ok": True}


async def receive(file, d):
    p, n = Path(d) / "up", 0
    with p.open("wb") as f:
        while chunk := await file.read(1 << 20):
            n += len(chunk)
            if n > MAX_BYTES:
                bad("הקובץ גדול מדי", 413)
            f.write(chunk)
    return p


@app.post("/api/scripts/{id}/recording", dependencies=A)
async def recording(id: str, file: UploadFile = File()):
    """הקלטה אנושית או שיר מולחן במקום הקריינות."""
    s = R.state.find("scripts", id) or bad("לא נמצא", 404)
    key = f"radio/cache/rec-{uuid.uuid4().hex[:12]}.mp3"
    with tempfile.TemporaryDirectory() as d:
        p = await receive(file, d)
        try:
            dur = await asyncio.to_thread(audio.master, p, Path(d) / "o.mp3", .3)
        except audio.AudioError as e:
            bad(e)
        await asyncio.to_thread(R.state.store.put_file, key, Path(d) / "o.mp3")
    with R.state.lock:
        old, s["recording"] = s.get("recording"), {"key": key, "dur": dur}
        R.touch(id)
    if old:
        R.state.store.delete(old["key"])
    return {"ok": True}


@app.get("/api/scripts/{id}/audio", dependencies=A)
def hear_script(id: str):
    s = R.state.find("scripts", id) or bad("לא נמצא", 404)
    if s.get("recording"):
        return Response(R.state.store.get(s["recording"]["key"]), media_type="audio/mpeg")
    text = s["text"].replace("{greeting}", "בוקר טוב ילדים!").replace("{hour}", "תשע")
    bed = None if s["role"] == "breath" else {"evening": "calm", "night": None, "jingle": "jingle"}.get(s["slot"], "day")
    try:
        key, _ = R.make_voice(text, bed_of(id, bed))
        hk, _ = R.hen_key(key, text, id)
        if hk and R.state.d["voice"].get(hk):
            key = hk
    except audio.AudioError as e:
        bad(e, 502)
    return Response(R.state.store.get(key), media_type="audio/mpeg")


@app.post("/api/media", dependencies=A)
async def upload(file: UploadFile = File(), kind: str = Form(), title: str = Form(), artist: str = Form(""), license: str = Form()):
    title, artist, license = title.strip()[:100], artist.strip()[:100], license.strip()[:300]
    if kind not in PREFIX or not title or len(license) < 3:
        bad("צריך סוג, שם, ומקור הזכויות של הקובץ")
    with tempfile.TemporaryDirectory() as d:
        p = await receive(file, d)
        try:
            await asyncio.to_thread(R.add_media, p, kind, title, artist, license)
        except audio.AudioError as e:
            bad(e)
    return {"ok": True}


@app.get("/api/media/{id}/audio", dependencies=A)
def hear_media(id: str):
    m = R.state.find("media", id) or bad("לא נמצא", 404)
    return Response(R.state.store.get(m["key"]), media_type="audio/mpeg")


@app.post("/api/media/{id}/play", dependencies=A)
def play_media(id: str):
    m = R.state.find("media", id) or bad("לא נמצא", 404)
    if not CONTROL_TOKEN:
        bad("חסר CONTROL_TOKEN")
    R.play_now(m)
    return {"ok": True}


@app.delete("/api/media/{id}", dependencies=A)
def del_media(id: str):
    with R.state.lock:
        m = R.state.find("media", id) or bad("לא נמצא", 404)
        R.state.d["media"].remove(m)
        R.touch()
    R.state.store.delete(m["key"])
    return {"ok": True}


@app.post("/api/greetings", dependencies=A)
def add_greeting(b: dict = Body()):
    try:
        g = greetings.validate(b)
        day = date.fromisoformat(str(b.get("date")))
        at = str(b.get("time") or f"{int(b.get('hour')):02}:00")
        datetime.strptime(at, "%H:%M")
    except (ValueError, TypeError) as e:
        bad(e if not any(w in str(e).lower() for w in ("invalid", "format", "none")) else "תאריך או שעה לא תקינים")
    if len(at) != 5 or not "07:00" <= at <= "18:20" or not 0 <= (day - datetime.now(planner.TZ).date()).days <= 366:
        bad("אפשר לשדר ברכות בכל יום בין 7:00 ל-18:20")
    if datetime.combine(day, datetime.strptime(at, "%H:%M").time(), planner.TZ).timestamp() < time.time() + 300:
        bad("השעה הזאת כבר עברה או קרובה מדי. צריך לפחות 5 דקות מראש")
    with R.state.lock:
        R.state.d["greetings"].append({"id": "g" + uuid.uuid4().hex[:10], **g, "date": day.isoformat(), "time": at})
        R.touch()
    return {"ok": True, "text": greetings.texts(g)[0]}


@app.delete("/api/greetings/{id}", dependencies=A)
def del_greeting(id: str):
    R.drop_greeting(R.state.find("greetings", id) or bad("לא נמצא", 404))
    return {"ok": True}


@app.post("/api/settings", dependencies=A)
def settings(b: dict = Body()):
    try:
        days = sorted({date.fromisoformat(x).isoformat() for x in b["free_dates"]})[:200]
    except (ValueError, KeyError, TypeError):
        bad("תאריך לא תקין")
    with R.state.lock:
        R.state.d["settings"]["free_dates"] = days
        R.touch()
    return {"ok": True}


@app.post("/api/skip", dependencies=A)
async def skip():
    try:
        async with httpx.AsyncClient(timeout=5) as c:
            r = await c.post(f"{RADIO_URL}/control/skip", headers={"X-Radio-Token": CONTROL_TOKEN})
        r.raise_for_status()
    except httpx.HTTPError:
        bad("השרת המשדר לא ענה", 502)
    return {"ok": True}
