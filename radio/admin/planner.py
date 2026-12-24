"""מתכנן השידורים: מתרגם את בנק התסריטים ללוח מדויק לשבוע קדימה.

הפלט הוא radio/plan/plan.txt. כל שורה: זמן התחלה (epoch), משך, עוצמה, קובץ, כותרת, אמן, מזהה, סוג, תחילת בלוק (או 0).
ה-VPS מנגן ממנו לבד, ולכן השידור ממשיך גם כשהפאנל למטה.
"""
import random
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

TZ = ZoneInfo("Asia/Jerusalem")
DAYS = 7
HOUR = ["שתים עשרה", "אחת", "שתיים", "שלוש", "ארבע", "חמש", "שש", "שבע", "שמונה", "תשע", "עשר", "אחת עשרה"]
GAIN = {"day": 0, "evening": -4, "night": -9}  # dB. הלילה שקט במיוחד
REPEAT = 3 * 3600  # קטע דיבור לא חוזר תוך שלוש שעות
SHARE = .37  # ביום: בערך 20 דקות דיבור בכל שעה (סוף השעה תמיד מוזיקה, ולכן קצת יותר משליש)
SORTS = ("story", "game", "ask", "riddles", "sketch", "story", "jokes", "ask", "sketch")  # סדר הקטעים הארוכים
LINK = 22 * 60  # קטע מעבר קצר בין שני שירים, בערך פעמיים בשעה. יותר מזה בא על חשבון הסיפורים
# פינות שכבר הוקלטו ומתאימות לכל שעה: ביום של קבוצה א משלימים מקבוצה ב, ולהפך
OTHERS = {"story": "story", "fact": "ask", "move": "game"}
# לילה: שעה, תסריט, נוף צליל שהתסריט מדבר עליו
NIGHT = [("20:30", "night-1", "rain"), ("22:00", "night-2", "waves"), ("23:00", "night-8", "musicbox"), ("00:00", "night-7", "stream"),
         ("01:00", "night-4", "forest"), ("02:00", "night-3", "rain"), ("03:00", "night-10", "waves"), ("04:00", "night-6", "stream"),
         ("05:00", "night-5", "forest"), ("06:00", "night-9", "musicbox")]


FEATURES = {9: "9", 11: "fact", 14: "story", 15: "move", 16: "16", 17: "story"}  # A ביום זוגי, B באי זוגי


class Plan:
    def __init__(self, state, say, start, recent=()):
        """say(text, bed, ref) מחזיר (קובץ, משך) או None כשאין קריינות."""
        self.s, self.say_fn, self.t, self.items = state, say, float(start), []
        self.rng, self.decks, self.aired = random.Random(int(start) // 86400), {}, {}
        self.due = []
        self.t0, self.n0, self.turn, self.set = float(start), 0, 0, "A"
        self.linked, self.date = 0., ""
        self.recent = list(recent)
        self.by = {x["id"]: x for x in state["scripts"]}
        self.media = {}
        for m in state["media"]:
            self.media.setdefault(m["kind"], []).append(m)

    def put(self, key, dur, gain, title, ref, kind, artist="", anchor=False):
        self.items.append({"at": self.t, "dur": dur, "gain": gain, "key": key, "title": title, "artist": artist, "ref": ref, "kind": kind, "anchor": anchor})
        self.t += dur

    def play(self, *kinds, gain=0):
        """משמיע את השיר הבא מהסוג הראשון שקיים. אין חזרה על שיר עד שכל האחרים נוגנו."""
        if kinds[0] in ("happy", "shabbat", "calm") and not gain <= GAIN["night"]:
            while self.due and self.due[0][0] <= self.t + 75 and (not self.items or self.items[-1]["kind"] in GREET_AFTER):  # ברכה נכנסת בין שירים, הכי קרוב לשעה שלה
                self.greeting(self.due.pop(0)[1])
        kind = next((k for k in kinds if self.media.get(k)), None)
        if not kind:
            return False
        deck = self.decks.setdefault(kind, [])
        if not deck:
            ids = self.rng.sample(self.media[kind], len(self.media[kind]))
            known = {m["id"] for m in ids}
            mine = [r for r in self.recent[-200:] if r in known]
            late = set(mine[-(len(ids) // 2):]) if len(ids) > 1 else set()  # מה שנוגן ממש עכשיו עובר לסוף הסבב
            deck += [m for m in ids if m["id"] not in late] + [m for m in ids if m["id"] in late]
        m = deck.pop(0)
        self.recent.append(m["id"])
        self.put(m["key"], m["dur"], gain, m["title"], m["id"], kind, m.get("artist", ""))
        return True

    def text(self, text, title, ref, mood="day", bed="auto", rec=None, kind="talk"):
        bed = {"day": "day", "evening": "calm", "night": None}[mood] if bed == "auto" else bed
        got = (rec["key"], rec["dur"]) if rec else self.say_fn(text, bed, ref)
        if not got:
            return False
        self.put(got[0], got[1], GAIN[mood], title, ref, kind)
        self.aired[ref] = self.t
        return True

    def say(self, sid, mood="day"):
        s = self.by.get(sid)
        if not s or not s["approved"]:
            return False
        return self.text(s["text"], s["title"], sid, mood, None if s["role"] == "breath" else "auto", s.get("recording"), s["role"])

    def has(self, sid, mood="day"):
        """האם התסריט מאושר וכבר מוקלט."""
        s = self.by.get(sid)
        return bool(s and s["approved"] and (s.get("recording") or self.say_fn(s["text"], {"day": "day", "evening": "calm"}[mood], sid)))

    def jingle(self, sid):
        """ג'ינגל מדובר עם מוזיקה. עד שהוא מוקלט מתנגן הצליל הקצר."""
        s = self.by.get(sid)
        if s and s["approved"] and self.text(s["text"], s["title"], sid, "day", "jingle", s.get("recording"), "jingle"):
            return True
        return self.play("jingle")

    def long(self, end):
        """הקטע הארוך הבא: לפי סדר הסוגים, זה ששודר הכי מזמן, ורק אם הוא מוקלט ונכנס עד סוף הבלוק."""
        every = [(s["id"], s["sort"]) for s in self.s["scripts"] if s["slot"] == "long"] + [(f"{'B' if self.set == 'A' else 'A'}-{k}", v) for k, v in OTHERS.items()]
        for k in range(len(SORTS)):
            c = [i for i, sort in every if sort == SORTS[(self.turn + k) % len(SORTS)] and self.t - self.aired.get(i, 0) > REPEAT]
            self.rng.shuffle(c)
            for i in sorted(c, key=lambda i: self.aired.get(i, 0)):
                s = self.by.get(i)
                got = s and s["approved"] and (s.get("recording") or self.say_fn(s["text"], "day", i))
                if got and self.t + (got["dur"] if isinstance(got, dict) else got[1]) < end - 60:
                    self.turn += k + 1
                    return self.say(i)
        return False

    def mix(self, end, kinds=("happy",)):
        """מוזיקה, וקטע ארוך בכל פעם שהדיבור בבלוק יורד משליש מהזמן. תמיד יש שיר בין קטע לקטע."""
        while self.t < end - 20:
            if not self.play(*kinds):
                self.t = end  # אין מוזיקה: ה-VPS ינגן מתיקיית הגיבוי
                return
            if self.link(end):
                continue
            spoken = sum(x["dur"] for x in self.items[self.n0:] if x["kind"] not in GREET_AFTER or x["kind"] == "greeting")
            if spoken < SHARE * (self.t - self.t0) and not (self.due and self.due[0][0] <= self.t + 75):  # ברכה מחכה: היא קודמת
                self.long(end)

    def link(self, end):
        """משפט או שניים בין שיר לשיר. לא כשברכה מחכה, ולא אותו מעבר תוך שלוש שעות."""
        if self.t - self.linked < LINK or self.t > end - 90 or (self.due and self.due[0][0] <= self.t + 75):
            return False
        c = [s["id"] for s in self.s["scripts"] if s["slot"] == "link" and self.t - self.aired.get(s["id"], 0) > REPEAT and self.has(s["id"])]
        if c:
            self.rng.shuffle(c)
            if self.say(min(c, key=lambda i: self.aired.get(i, 0))):
                self.linked = self.t
                return True
        return False

    def daily(self):
        """הפרק החדש של היום: לכל תאריך פרק משלו, והוא משודר כמה פעמים באותו יום ולא חוזר אחר כך."""
        return any(self.say(s["id"]) for s in self.s["scripts"] if s["slot"] == "daily" and s["date"] == self.date)

    def show(self, part, d):
        """פתיח או סגיר של תוכנית, בשתי גרסאות לסירוגין. בשבת בבוקר לא מדברים על נעליים."""
        return self.say(f"sh-{part}{2 if d == 6 else d % 2 + 1}")

    # ---------- בלוקים ----------
    def hourly(self, h):
        s = self.by.get("hourly")
        if not s or not s["approved"]:
            return
        greet = "בוקר טוב ילדים!" if h < 12 else "צהריים טובים!"
        t = s["text"].replace("{greeting}", greet).replace("{hour}", HOUR[h % 12])
        self.text(t, s["title"], "hourly")

    def morning(self, d, n, end):
        """שלושה קטעי דיבור, ושני שירים אחרי כל משימה: זמן לבצע את מה שעמרי ביקש. אחר כך קטעים ארוכים."""
        self.jingle("jingle-open")
        if n == 0 and self.show("m-open", d):
            self.play("happy")
        new = self.has(f"m{d}-a")
        for talk in ("a", "b", "c") if new else (("open", "step1", "step2"), ("step3", "step4"), ("joke" if n % 2 == 0 else "", "step5", "song")):
            if any([self.say(f"m{d}-{x}") for x in talk]):
                for _ in range((2 if talk != "c" else 0) if new else 3):
                    if self.t < end - 20:
                        self.play("happy")
        if n in (1, 3):  # לפני שיוצאים לגן
            self.play("happy")
            self.daily()
        self.mix(end)
        if n == (1 if d == 6 else 3):
            self.show("m-close", d)

    def blocks(self, day):
        """(שעה, פעולה) לכל היום."""
        d, free = (day.weekday() + 1) % 7, day.isoformat() in self.s["settings"].get("free_dates", [])
        gan = d != 6 and not free
        B = []
        for hm, sid, sound in NIGHT:
            B.append((hm, lambda end, sid=sid, sound=sound: self.night(sid, sound, end)))
        if free:
            for h in (7, 8):
                B.append((f"{h:02}:00", lambda end, h=h: (self.hourly(h), self.mix(end))))
        else:
            for n, hm in enumerate(("07:00", "08:00") if d == 6 else ("07:00", "07:30", "08:00", "08:30")):
                B.append((hm, lambda end, n=n: self.morning(d, n, end)))
        for h in range(9, 18):
            if d == 5 and h > 15:
                continue
            B.append((f"{h:02}:00", lambda end, h=h: self.daytime(h, d, gan, end)))
        if d == 5:
            B.append(("15:30", lambda end: (self.jingle("jingle-open"), self.say("f-shabbat") or self.say("fri-shabbat"), self.mix(end, ("shabbat", "happy")))))
        B.append(("18:00", lambda end: (self.jingle("jingle-open"), self.say("f-18" if d == 5 else "x-18"), self.play("happy"), self.daily(),
                                      self.mix(end, ("shabbat", "happy") if d == 5 else ("happy",)), self.show("d-close", d))))
        B += [("18:30", lambda end: self.evening(["eve-1", "eve-2", "eve-6"], end, "x-eve1")), ("19:10", lambda end: self.evening(["eve-8", "eve-7", "eve-5"], end, "f-eve2" if d == 5 else "A-eve2")),
              ("19:50", lambda end: self.evening(["eve-3", "eve-4", "eve-9"], end, "AB"[d % 2] + "-eve3")), ("20:22", lambda end: self.evening(["eve-10"], end, "x-eve4"))]
        return sorted(B, key=lambda b: b[0])

    def daytime(self, h, d, gan, end):
        """פינה קבועה בתחילת השעה, ואחריה מוזיקה וקטעים ארוכים."""
        x = "AB"[d % 2]
        self.jingle("jingle-open")
        if h == 9 and self.show("d-open", d):
            self.play("happy")
        spoke = False
        if h == 13:
            spoke = gan and (d == 5 and self.say("f-13") or self.say(f"{x}-13"))
        elif h == 10 and self.has(f"{x}-riddle") and self.has(f"{x}-answer"):
            spoke = self.say(f"{x}-riddle")
            self.play("happy")
            self.say(f"{x}-answer")
        elif h in FEATURES:
            spoke = h == 17 and self.daily() or self.say(f"{x}-{FEATURES[h]}")
        elif h == 12:
            spoke = self.daily()
        if not spoke and not (h in (13, 16) and gan and self.say("noon-1")):
            self.hourly(h)
        if h in (14, 17) and self.media.get("podcast"):
            self.say("noon-10")
            self.play("podcast")
        self.mix(end)

    def greeting(self, g):
        from greetings import T, texts
        for i, t in enumerate(texts(g)):
            if i and self.play("birthday"):  # שיר מושר, אם הועלה, במקום הקראה
                return
            self.text(t, "שיר יום הולדת" if i else T[g["type"]][0], g["id"], kind="greeting")

    def evening(self, ids, end, new=""):
        """קטע אחד ארוך ואחריו מוזיקה רגועה. עד שהוא מוקלט: הקטעים הקצרים הישנים."""
        for sid in [new] if self.has(new, "evening") else ids:
            self.say(sid, "evening")
            for _ in range(2):
                if self.t < end - 20:
                    self.play("calm", gain=GAIN["evening"])
        while self.t < end - 20 and self.play("calm", gain=GAIN["evening"]):
            pass

    def night(self, sid, sound, end):
        """לכל היותר משפט אחד בשעה, ורק נוף הצליל שהמשפט מתאר."""
        if self.media.get(sound) and not self.has("x-eve4", "evening"):  # אחרי "לילה טוב" של עמרי אין דיבורים
            self.say(sid, "night")
        while self.t < end - 60 and self.play(sound, "calm", gain=GAIN["night"]):
            pass

    def build(self, start, until):
        day = datetime.fromtimestamp(start, TZ).date() - timedelta(days=1)
        marks = []
        while (at := datetime.combine(day, datetime.min.time(), TZ)).timestamp() < until + 86400:
            for hm, fn in self.blocks(day):
                marks.append((at.replace(hour=int(hm[:2]), minute=int(hm[3:])).timestamp(), day, fn))
            day += timedelta(days=1)
        for (t, day, fn), (end, _, _) in zip(marks, marks[1:]):
            if t < start - 1 or t >= until:
                continue
            if self.t < t:
                self.t = t
            n = self.n0 = len(self.items)
            self.date = day.isoformat()
            self.t0, self.set = self.t, "AB"[(day.weekday() + 1) % 7 % 2]
            if self.t < end - 30:
                fn(end)
            if len(self.items) > n:
                self.items[n]["anchor"] = t
        return self.items


def valid_refs(state):
    return ({s["id"] for s in state["scripts"] if s["approved"]} | {m["id"] for m in state["media"]} | {g["id"] for g in state["greetings"]})


# ברכה נכנסת רק אחרי מוזיקה: לא מיד אחרי עמרי, שמסיים ב"עכשיו שיר", ולא בין חידה לתשובה
GREET_AFTER = ("happy", "calm", "shabbat", "jingle", "podcast", "birthday", "greeting")


def greet_at(g):
    h, m = map(int, (g.get("time") or f"{g['hour']}:00").split(":"))
    return datetime.combine(datetime.fromisoformat(g["date"]).date(), datetime.min.time(), TZ).replace(hour=h, minute=m).timestamp()


def replan(state, old, now, say, changed=()):
    """שומר את מה שכבר קרוב לשידור (עד תחילת הבלוק הבא) ובונה מחדש את ההמשך."""
    ok = valid_refs(state)
    cut = next((i for i, x in enumerate(old) if x["anchor"] and x["at"] > now + 600), None)
    if cut is None:
        keep, start = [], block_start(state, now)
    else:
        keep, start = old[:cut], old[cut]["anchor"]
    keep = [x for x in keep if x["at"] + x["dur"] > now - 600 and x["ref"] in ok and x["ref"] not in changed]
    p = Plan(state, say, start, [x["ref"] for x in keep if x["kind"] in ("happy", "calm")])
    if keep:
        p.t = max(start, keep[-1]["at"] + keep[-1]["dur"])
    p.aired = {x["ref"]: x["at"] for x in keep}
    due = sorted(((greet_at(g), g) for g in state["greetings"] if greet_at(g) >= now - 300 and g["id"] not in p.aired), key=lambda x: x[0])
    for at, g in due:
        spot = next((i for i, x in enumerate(keep) if x["at"] >= max(at - 75, now + 240) and x["kind"] != "greeting" and not x["ref"].endswith("-answer")
                     and (not i or keep[i - 1]["kind"] in GREET_AFTER)), None)
        if at < start and spot is not None:  # נוספה ברגע האחרון, לתוך בלוק שכבר מתוכנן: דוחפים את ההמשך
            q = Plan(state, say, keep[spot]["at"])
            q.greeting(g)
            if keep[spot]["kind"] not in GREET_AFTER:
                q.play("happy")  # שיר בין הברכה לקטע הבא של עמרי
            late = q.t - keep[spot]["at"]
            keep[spot:] = q.items + [{**x, "at": x["at"] + late} for x in keep[spot:]]
            p.t = max(p.t, keep[-1]["at"] + keep[-1]["dur"])
        else:
            p.due.append((at, g))
    return keep + p.build(start, now + DAYS * 86400)


def play_now(plan, m, now, at):
    """מכניס שיר אחד בשעה at. מה שהיה אמור להתנגן בסופו ממשיך מיד אחריו."""
    end = at + m["dur"]
    over = [x for x in plan if x["at"] < end]
    lost = next((x["anchor"] for x in over if x["at"] > now and x["anchor"]), False)
    new = {"at": at, "dur": m["dur"], "gain": GAIN["night"] if m["kind"] in {n[2] for n in NIGHT} else 0, "key": m["key"], "title": m["title"],
           "artist": m.get("artist", ""), "ref": m["id"], "kind": m["kind"], "anchor": False}
    after = [dict(x) for x in plan if x["at"] >= end]
    if over and over[-1]["at"] + over[-1]["dur"] > end + 20:
        after.insert(0, {**over[-1], "at": end, "anchor": False})
    if lost and after:
        after[0]["anchor"] = lost
    return [x for x in plan if x["at"] <= now] + [new] + after


def block_start(state, now):
    p = Plan(state, lambda *a: None, now)
    day = datetime.fromtimestamp(now, TZ).date()
    marks = [datetime.combine(x, datetime.min.time(), TZ).replace(hour=int(hm[:2]), minute=int(hm[3:])).timestamp()
             for x in (day - timedelta(days=1), day) for hm, _ in p.blocks(x)]
    return max(m for m in marks if m <= now)


def dump(items):
    c = lambda s: " ".join(str(s).replace('"', "״").replace("\\", "").split())
    return "".join(f"{x['at']:.2f}\t{x['dur']:.2f}\t{x['gain']}\t{x['key'].removeprefix('radio/')}\t{c(x['title'])}\t{c(x['artist'])}\t{x['ref']}\t{x['kind']}\t{x['anchor'] or 0}\n" for x in items)


def parse(text):
    """קורא לוח קיים, כדי שהפעלה מחדש של הפאנל לא תשנה את מה שכבר באוויר."""
    out = []
    for line in text.splitlines():
        f = line.split("\t")
        if len(f) == 9:
            out.append({"at": float(f[0]), "dur": float(f[1]), "gain": float(f[2]), "key": "radio/" + f[3], "title": f[4], "artist": f[5],
                        "ref": f[6], "kind": f[7], "anchor": float(f[8]) or False})
    return out
