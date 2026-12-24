"""python -m unittest discover tests"""
import json
import sys
import unittest
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))
import greetings  # noqa: E402
import planner as P  # noqa: E402

SEED = json.loads((Path(__file__).parent.parent / "seed/scripts.json").read_text("utf-8"))

LONG = {s["id"] for s in SEED if s["slot"] == "long"}


def state():
    media = [{"id": f"{k}{i}", "key": f"radio/x/{k}{i}.mp3", "dur": d + i * 7, "kind": k, "title": k}
             for k, d, n in (("happy", 150, 9), ("calm", 180, 6), ("jingle", 3, 1), ("rain", 600, 1), ("waves", 600, 1), ("forest", 600, 1),
                             ("stream", 600, 1), ("musicbox", 300, 1)) for i in range(n)]
    return {"scripts": json.loads(json.dumps(SEED)), "media": media, "greetings": [], "voice": {}, "settings": {"free_dates": []}}


def say(text, bed, ref):
    return f"radio/cache/{ref}.mp3", len(text) / 14


def ts(*a):
    return datetime(*a, tzinfo=P.TZ).timestamp()


NOW = ts(2026, 12, 20, 5, 10)  # יום ראשון


class T(unittest.TestCase):
    def plan(self, st=None, now=NOW, old=(), **k):
        return P.replan(st or state(), list(old), now, say, **k)

    def loc(self, x):
        return datetime.fromtimestamp(x["at"], P.TZ)

    def test_continuous_for_a_week(self):
        p = self.plan()
        self.assertGreater(p[-1]["at"], NOW + 6.9 * 86400)
        for a, b in zip(p, p[1:]):
            gap = b["at"] - a["at"] - a["dur"]
            self.assertGreaterEqual(gap, -.01)
            self.assertLess(gap, 61)

    def test_each_day_gets_its_own_morning(self):
        for x in self.plan():
            if x["ref"].startswith("m") and x["ref"][1].isdigit():
                t = self.loc(x)
                self.assertEqual(int(x["ref"][1]), (t.weekday() + 1) % 7)
                self.assertTrue(7 <= t.hour < 9 or (t.hour == 9 and t.minute < 5), t)

    def test_steps_in_order_and_grouped(self):
        st = state()  # הבוקר הישן, לימים שבהם הקטעים החדשים לא מוקלטים
        st["scripts"] = [x for x in st["scripts"] if x["id"] not in ("m1-a", "m1-b", "m1-c") and x["slot"] != "show"]
        p = [x for x in self.plan(st) if self.loc(x).date() == date(2026, 12, 21) and "07:00" <= self.loc(x).strftime("%H:%M") < "07:29"]
        refs = [x["ref"] for x in p]
        steps = [i for i, r in enumerate(refs) if r.startswith("m1-step")]
        self.assertEqual([refs[i] for i in steps], [f"m1-step{i}" for i in range(1, 6)])
        self.assertEqual([b - a for a, b in zip(steps, steps[1:])][:2], [1, 4])  # 1+2 ברצף, שלושה שירים, ואז 3

    def test_night_and_evening_are_quiet(self):
        per_hour = defaultdict(int)
        for x in self.plan():
            t = self.loc(x)
            if t.hour >= 21 or t.hour < 6:
                self.assertNotIn(x["kind"], ("happy", "jingle", "joke", "greeting"))
                self.assertEqual(x["gain"], -9)
                per_hour[(t.date(), t.hour)] += x["kind"] == "night"
            if t.hour == 19:
                self.assertNotEqual(x["kind"], "happy")
        self.assertLessEqual(max(per_hour.values()), 1)

    def test_night_line_matches_sound(self):
        want = {sid: s for _, sid, s in P.NIGHT}
        p = self.plan()
        for a, b in zip(p, p[1:]):
            if a["ref"] in want:
                self.assertEqual(b["kind"], want[a["ref"]])

    def test_friday_and_saturday(self):
        p = self.plan()
        fri = [self.loc(x) for x in p if x["ref"] == "f-shabbat"]
        self.assertEqual([(t.weekday(), t.hour, t.minute // 10) for t in fri], [(4, 15, 3)])
        self.assertFalse([x for x in p if x["ref"] == "noon-1" and self.loc(x).weekday() == 5])

    def test_new_host_day(self):
        p = self.plan()
        at = lambda ref, d: [self.loc(x).strftime("%H:%M") for x in p if x["ref"] == ref and self.loc(x).date() == date(2026, 12, d)]
        self.assertEqual([len(at(f"m4-{k}", 24)) for k in "abc"], [4, 4, 4])
        self.assertEqual([len(at(f"m5-{k}", 25)) for k in "abc"], [4, 4, 4])
        for ref, d, h in (("A-9", 24, "09:0"), ("A-riddle", 24, "10:0"), ("A-13", 24, "13:0"), ("A-move", 24, "15:0"), ("A-16", 24, "16:0"), ("x-18", 24, "18:0"),
                          ("x-eve1", 24, "18:3"), ("A-eve2", 24, "19:1"), ("A-eve3", 24, "19:5"), ("x-eve4", 24, "20:2"), ("B-9", 25, "09:0"), ("f-13", 25, "13:0"),
                          ("B-story", 25, "14:0"), ("f-shabbat", 25, "15:3"), ("f-18", 25, "18:0"), ("f-eve2", 25, "19:1"), ("B-eve3", 25, "19:5"), ("x-eve4", 25, "20:2")):
            self.assertEqual([t[:4] for t in at(ref, d)], [h], ref)
        i = next(i for i, x in enumerate(p) if x["ref"] == "A-riddle")
        self.assertEqual((p[i + 1]["kind"], p[i + 2]["ref"]), ("happy", "A-answer"))
        self.assertFalse([x for x in p if x["ref"].startswith("night-")])

    def test_old_scripts_until_recorded(self):
        new = {s["id"] for s in SEED if s.get("auto")}
        p = P.replan(state(), [], NOW, lambda t, b, r: None if r in new else say(t, b, r))
        refs = {x["ref"] for x in p}
        self.assertFalse(refs & new)
        self.assertTrue({"m4-open", "fri-shabbat", "eve-1", "night-2", "hourly", "noon-1"} <= refs)

    def test_free_day_has_no_gan(self):
        st = state()
        st["settings"]["free_dates"] = ["2026-12-21"]
        for x in self.plan(st):
            if self.loc(x).date() == date(2026, 12, 21):
                self.assertFalse(x["ref"].startswith("m1-") or x["ref"] == "noon-1")

    def test_unapproved_never_airs_and_riddle_gets_answer(self):
        st = state()
        self.assertFalse([x for x in self.plan(st) if x["ref"] in ("invite", "riddle-1")])
        for s in st["scripts"]:
            s["approved"] = s["approved"] and s["id"] not in LONG
        self.assertFalse([x for x in self.plan(st) if x["ref"] in LONG])

    def test_new_episode_every_day(self):
        """בכל תאריך משודר רק הפרק שלו, בבוקר, בצהריים, ב־17:00 וב־18:00, ולא אחרי שהיום נגמר."""
        st = state()
        for s in st["scripts"]:
            s["approved"] = s["approved"] or s["slot"] == "daily"
        got = defaultdict(list)
        for x in self.plan(st, ts(2027, 1, 9, 21, 0)):
            if x["ref"].startswith("dl-"):
                got[self.loc(x).strftime("%Y%m%d")].append((x["ref"][3:], self.loc(x).hour))
        self.assertEqual(sorted(got), [f"202701{d}" for d in range(10, 17)])
        for d, v in got.items():
            self.assertEqual({r for r, _ in v}, {d})
            self.assertEqual([h for _, h in v if h > 9], [12, 18] if d == "20270115" else [12, 17, 18], d)
            self.assertEqual(sum(h <= 9 for _, h in v), 1 if d == "20270116" else 2, d)

    def test_twenty_minutes_of_talk_an_hour(self):
        """עם כל הקטעים הארוכים: בערך 20 דקות דיבור בשעה, תמיד שיר בין קטעים, ואותו קטע לא חוזר תוך שלוש שעות."""
        st = state()
        for s in st["scripts"]:
            s["approved"] = s["approved"] or s["slot"] in ("long", "link", "show")
        p = P.replan(st, [], NOW, lambda t, b, r: (f"radio/cache/{r}.mp3", len(t) / 10.2))
        music, hours, last, count = set(P.GREET_AFTER), defaultdict(float), {}, defaultdict(int)
        for a, b in zip(p, p[1:]):
            t = self.loc(a)
            if 7 <= t.hour < 18:
                if a["kind"] not in music:
                    hours[(t.date(), t.hour)] += a["dur"] / 60
                if a["ref"] in LONG:
                    self.assertIn(b["kind"], music)
                    self.assertGreater(a["at"] - last.get(a["ref"], 0), P.REPEAT)
                    last[a["ref"]] = a["at"]
                    count[(t.date(), a["ref"])] += 1
        v = sorted(hours.values())
        print("minutes of talk an hour: min %.1f avg %.1f max %.1f; most repeats of one piece in a day %d, avg %.1f" % (v[0], sum(v) / len(v), v[-1], max(count.values()), sum(count.values()) / len(count)))
        self.assertGreater(sum(v) / len(v), 15)
        self.assertLess(v[-1], 26)
        day = [(self.loc(x).strftime("%H:%M"), x["ref"]) for x in p if self.loc(x).date() == date(2026, 12, 24) and x["ref"].startswith("sh-")]
        self.assertEqual([r for _, r in day], ["sh-m-open1", "sh-m-close1", "sh-d-open1", "sh-d-close1"], day)
        self.assertTrue(day[0][0] < "07:05" and "08:5" < day[1][0] < "09:06" and day[2][0] < "09:08" and "18:2" < day[3][0] < "18:36", day)
        links = [i for i, x in enumerate(p) if x["ref"].startswith("ln-")]
        print("links a day %.1f" % (len(links) / 7))
        self.assertGreater(len(links), 7 * 15)
        for i in links:
            self.assertTrue(p[i - 1]["kind"] in music and p[i + 1]["kind"] in music, p[i])

    def test_talk_not_repeated(self):
        last = {}
        for x in self.plan():
            if x["ref"] in {f"noon-{i}" for i in range(2, 10)}:
                self.assertGreater(x["at"] - last.get(x["ref"], 0), P.REPEAT - 60)
                last[x["ref"]] = x["at"]

    def test_greeting_on_its_day_and_hour(self):
        st = state()
        st["greetings"] = [{"id": "g1", "date": "2026-12-22", "hour": 16, **greetings.validate({"type": "birthday", "gender": "f", "name": "נועה", "age": 5})}]
        g = [x for x in self.plan(st) if x["ref"] == "g1"]
        self.assertEqual(len(g), 2)
        self.assertTrue(-76 <= g[0]["at"] - ts(2026, 12, 22, 16, 0) <= 480, self.loc(g[0]))
        self.assertIn("שחוגגת היום יום הולדת חמש", greetings.texts(st["greetings"][0])[0])

    def test_greeting_to_the_minute_and_last_minute(self):
        base = greetings.validate({"type": "birthday", "gender": "f", "name": "נועה", "age": 5})
        st = state()
        for i, (d, t) in enumerate((("2026-12-21", "07:45"), ("2026-12-22", "16:25"), ("2026-12-25", "15:40"), ("2026-12-26", "18:20"))):
            st["greetings"].append({"id": f"g{i}", "date": d, "time": t, **base})
        p = self.plan(st)
        for g in st["greetings"]:
            x = [x for x in p if x["ref"] == g["id"]]
            self.assertEqual(len(x), 2)
            self.assertTrue(-76 <= x[0]["at"] - P.greet_at(g) <= 480, (g["time"], self.loc(x[0])))
        old, now = self.plan(), ts(2026, 12, 22, 16, 5)
        old = P.replan(state(), old, now, say)
        st["greetings"] = [{"id": "late", "date": "2026-12-22", "time": "16:20", **base}]
        p = P.replan(st, old, now, say)
        x = [x for x in p if x["ref"] == "late"]
        self.assertEqual(len(x), 2)
        self.assertTrue(-76 <= x[0]["at"] - P.greet_at(st["greetings"][0]) <= 480, self.loc(x[0]))
        for a, b in zip(p, p[1:]):
            self.assertGreaterEqual(b["at"] - a["at"] - a["dur"], -1)
        again = P.replan(st, p, now + 600, say)
        self.assertEqual(len([x for x in again if x["ref"] == "late"]), 2)

    def test_greeting_never_breaks_a_talk(self):
        """לפני ברכה ואחריה תמיד מוזיקה: עמרי הבטיח שיר, או תשובה לחידה, והברכה לא נכנסת באמצע."""
        base, music, worst = greetings.validate({"type": "proud", "gender": "f", "name": "נועה", "what": "ציור"}), ("happy", "calm", "shabbat", "jingle"), 0
        for d in ("2026-12-23", "2026-12-24", "2026-12-25"):
            for m in range(7 * 60, 18 * 60 + 21, 7):
                g = {"id": "g", "date": d, "time": f"{m // 60:02}:{m % 60:02}", **base}
                for late in (False, True):
                    st = state()
                    now = P.greet_at(g) - (300 if late else 7200)
                    old = self.plan(st, now - 3600) if late else ()
                    st["greetings"] = [g]
                    p = self.plan(st, now, old)
                    i = [k for k, x in enumerate(p) if x["ref"] == "g"]
                    self.assertEqual(len(i), 1, (d, g["time"], late))
                    i = i[0]
                    self.assertIn(p[i - 1]["kind"], music, (d, g["time"], late))
                    self.assertIn(p[i + 1]["kind"], music, (d, g["time"], late))
                    worst = max(worst, p[i]["at"] - P.greet_at(g))
        self.assertLessEqual(worst, 480)
        print("worst", round(worst))

    def test_sung_birthday_song_only_after_greeting(self):
        st = state()
        st["media"].append({"id": "bd", "key": "radio/jingles/bd.mp3", "dur": 90, "kind": "birthday", "title": "יום הולדת"})
        st["greetings"] = [{"id": "g1", "date": "2026-12-22", "hour": 16, **greetings.validate({"type": "gan", "gender": "m", "name": "דן", "age": 4})}]
        p = self.plan(st)
        i = [n for n, x in enumerate(p) if x["ref"] == "bd"]
        self.assertEqual(len(i), 1)
        self.assertEqual(p[i[0] - 1]["ref"], "g1")

    def test_play_now(self):
        rain = lambda at, a=False: {"at": at, "dur": 600., "gain": -9, "key": "radio/night/r.mp3", "title": "גשם", "artist": "", "ref": "r", "kind": "rain", "anchor": a}
        m = {"id": "x", "key": "radio/day/x.mp3", "dur": 180., "kind": "happy", "title": "בדיקה"}
        p = P.play_now([rain(0.), rain(600.), rain(1200., 1200.)], m, 100., 265.)
        self.assertEqual([(x["at"], x["ref"]) for x in p], [(0., "r"), (265., "x"), (445., "r"), (600., "r"), (1200., "r")])
        p = P.play_now([rain(0.), rain(600., 600.), rain(1200.)], m, 400., 565.)
        self.assertEqual([(x["at"], x["ref"], x["anchor"]) for x in p], [(0., "r", False), (565., "x", False), (745., "r", 600.), (1200., "r", False)])

    def test_replan_keeps_near_future_and_drops_removed(self):
        st, old = state(), self.plan()
        now = ts(2026, 12, 20, 7, 12)
        new = self.plan(st, now, old)
        near = [x for x in old if now <= x["at"] < ts(2026, 12, 20, 7, 30)]
        self.assertTrue(near and all(x in new for x in near))
        for a, b in zip(new, new[1:]):
            self.assertGreaterEqual(b["at"] - a["at"] - a["dur"], -.01)
        gone = near[0]["ref"]
        st["media"] = [m for m in st["media"] if m["id"] != gone]
        st["scripts"] = [s for s in st["scripts"] if s["id"] != gone]
        self.assertFalse([x for x in self.plan(st, now, old) if x["ref"] == gone])

    def test_song_not_repeated_too_soon(self):
        songs = [x["ref"] for x in self.plan() if x["kind"] == "happy"]
        for i in range(len(songs) - 4):
            self.assertEqual(len(set(songs[i:i + 4])), 4)

    def test_plan_survives_restart(self):
        old = self.plan()
        new = self.plan(now=NOW + 60, old=P.parse(P.dump(old)))
        self.assertEqual([x["key"] for x in new if x["at"] > NOW][:18], [x["key"] for x in old if x["at"] > NOW][:18])  # עד השיר הראשון של הבוקר

    def test_dst_change(self):
        p = self.plan(now=ts(2027, 3, 25, 20, 0))  # מעבר לשעון קיץ ב-26.3.2027
        self.assertTrue([x for x in p if x["ref"] == "m5-a" and self.loc(x).strftime("%d %H:%M")[:7] == "26 07:0"])

    def test_full_name_rejected(self):
        with self.assertRaises(ValueError):
            greetings.validate({"type": "trip", "gender": "m", "name": "דן כהן"})


if __name__ == "__main__":
    unittest.main()
