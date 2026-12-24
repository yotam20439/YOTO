"""אחסון: Cloudflare R2 (או תיקייה מקומית לפיתוח) וקובץ מצב אחד."""
import json
import logging
import os
import shutil
import threading
from datetime import datetime, timezone
from pathlib import Path

import spell

log = logging.getLogger("radio.store")
STATE_KEY = "radio-admin/state.json"  # מחוץ ל-radio/ ולכן לא מסונכרן ל-VPS
SEED = Path(__file__).parent / "seed" / "scripts.json"
TYPES = {".mp3": "audio/mpeg", ".json": "application/json", ".txt": "text/plain; charset=utf-8"}


class LocalStore:
    def __init__(self, root):
        self.root = Path(root)

    def put_file(self, key, path):
        dst = self.root / key
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_name("." + dst.name + ".tmp")
        shutil.copyfile(path, tmp)
        tmp.replace(dst)

    def put_text(self, key, text):
        dst = self.root / key
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_name("." + dst.name + ".tmp")
        tmp.write_text(text, "utf-8")
        tmp.replace(dst)

    def get(self, key):
        """מחזיר bytes, או None רק אם הקובץ באמת לא קיים."""
        try:
            return (self.root / key).read_bytes()
        except FileNotFoundError:
            return None

    def delete(self, key):
        (self.root / key).unlink(missing_ok=True)


class R2Store:
    def __init__(self):
        import boto3
        from botocore.config import Config
        self.bucket = os.environ["R2_BUCKET"]
        self.s3 = boto3.client(
            "s3", endpoint_url=os.environ["R2_ENDPOINT"], region_name="auto",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"], aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            config=Config(retries={"max_attempts": 4, "mode": "standard"},
                          request_checksum_calculation="when_required", response_checksum_validation="when_required"))

    def put_file(self, key, path):
        self.s3.upload_file(str(path), self.bucket, key, ExtraArgs={"ContentType": TYPES.get(Path(key).suffix, "application/octet-stream")})

    def put_text(self, key, text):
        self.s3.put_object(Bucket=self.bucket, Key=key, Body=text.encode(), ContentType=TYPES[Path(key).suffix])

    def get(self, key):
        try:
            return self.s3.get_object(Bucket=self.bucket, Key=key)["Body"].read()
        except self.s3.exceptions.NoSuchKey:
            return None

    def delete(self, key):
        self.s3.delete_object(Bucket=self.bucket, Key=key)


def open_store():
    if os.getenv("R2_BUCKET"):
        return R2Store()
    log.warning("R2 לא מוגדר: שומר בתיקייה מקומית. מתאים לפיתוח בלבד.")
    return LocalStore(os.getenv("LOCAL_STORE", "./local-r2"))


class State:
    """המצב כולו בזיכרון ונשמר בכל שינוי. מיועד לתהליך אחד בלבד."""

    def __init__(self, store):
        self.store, self.lock, self.version = store, threading.RLock(), 0
        raw = store.get(STATE_KEY)  # תקלת רשת זורקת שגיאה, כדי לא לדרוס מצב קיים
        seed = json.loads(SEED.read_text("utf-8"))
        self.d = json.loads(raw) if raw else {"scripts": [], "media": [], "greetings": [], "voice": {}, "settings": {"free_dates": []}}
        have = {s["id"] for s in self.d["scripts"]}
        self.d["scripts"] += [s for s in seed if s["id"] not in have]
        new = {s["id"]: s for s in seed if s.get("rev")}
        for s in self.d["scripts"]:  # תיקון נוסח שהגיע עם הקוד. נכנס פעם אחת, ועריכה מאוחרת בפאנל נשמרת
            if s["id"] in new and s.get("rev", 0) < new[s["id"]]["rev"]:
                s.update(text=new[s["id"]]["text"], rev=new[s["id"]]["rev"])
        for s in self.d["scripts"]:
            s["text"] = spell.fix(s["text"])
        ok = {s["id"] for s in seed if s.get("ok")}
        for s in self.d["scripts"]:  # יותם אישר להקליט: נכנס פעם אחת, בלי לגעת בנוסח שנערך בפאנל
            if s["id"] in ok and not s.get("ok"):
                s.update(approved=True, auto=True, ok=1)
        if raw is None:
            self.save()

    def save(self, replan=True):
        with self.lock:
            text = json.dumps(self.d, ensure_ascii=False, indent=1)
            self.store.put_text(STATE_KEY, text)
            day = datetime.now(timezone.utc).strftime("%a").lower()
            if getattr(self, "backup_day", None) != day:  # גיבוי מתגלגל של שבוע
                safe = {**self.d, "greetings": []}  # שמות ילדים לא נשמרים בגיבויים
                self.store.put_text(f"radio-admin/backup/state-{day}.json", json.dumps(safe, ensure_ascii=False))
                self.backup_day = day
            if replan:
                self.version += 1

    def find(self, table, id):
        return next((x for x in self.d[table] if x["id"] == id), None)
