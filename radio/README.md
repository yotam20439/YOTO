# הרדיו של Myostudio

רדיו ילדים בעברית, 24/7, בכתובת אחת: `https://radio.myostudio.net/kids.mp3`

    admin/  פאנל הניהול ומתכנן השידורים   -> Railway
    R2      קבצי השמע ולוח השידורים       -> ה-bucket שלך, תחת radio/
    vps/    Liquidsoap, Icecast, Caddy     -> שרת במחיר קבוע

הפאנל כותב לוח מדויק ל-7 ימים קדימה. ה-VPS מוריד אותו מ-R2 ומנגן לבד, ולכן נפילה או פריסה ב-Railway לא עוצרת את השידור.

## התקנה

### 1. Cloudflare R2
ליצור bucket ייעודי לרדיו (המפתחות מוגבלים לרמת bucket) ושני מפתחות API:
- **קריאה וכתיבה** ל-Railway
- **קריאה בלבד** (Object Read only) ל-VPS

### 2. VPS
Ubuntu 24.04, מעבד אחד, 2GB זיכרון. ב-DNS: רשומת A של `radio` לכתובת השרת. אם ה-DNS ב-Cloudflare: **DNS only** (ענן אפור), כי שידור רציף לא מתאים לפרוקסי.

    sudo bash vps/setup-vps.sh

הסקריפט מתקין Docker, שואל על פרטי R2, יוצר סיסמאות, פותח רק SSH ו-80/443, ומדפיס `CONTROL_TOKEN` להעתקה.

### 3. Railway
שירות חדש מה-repo, Root Directory: `/radio/admin`. משתנים לפי `admin/.env.example`. מופע (replica) אחד בלבד.
בהפעלה הראשונה נוצרים לבד 4 שירים שמחים, 3 רגועים, תיבת נגינה, גשם, ים, יער ומים, ואחר כך מוקלטים התסריטים.

### 4. יוטו
פלייליסט חדש, Add Stream, והדבקת הכתובת. צריך Wi-Fi.

## לוח השידורים

| שעה | תוכן |
|---|---|
| 07:00-09:00 | לפי היום בשבוע: פתיח, בדיחה, 5 שלבי התארגנות עם שיר אחרי כל שלב, שיר יציאה. סבב כל חצי שעה (בשבת כל שעה) |
| 09:00-18:30 | שירים עם עובדות, סיפורים, בדיחות, תנועה וברכות. "חוזרים מהגן" ב-13:00 וב-16:00. שישי 15:30: קבלת שבת |
| 18:30-20:30 | סיפורי הירדמות, נשימות ודמיון מודרך עם מוזיקה רגועה |
| 20:30-07:00 | נופי צליל שקטים, לכל היותר משפט אחד בבלוק |

השעות נקבעות ב-`admin/planner.py`.

## כדאי לדעת

- שינוי בפאנל נכנס לשידור מתחילת הבלוק הבא (עד כשעה, בערב עד 40 דקות, בלילה עד שעה וחצי). מחיקה והורדה מהשידור נכנסות תוך כמה דקות.
- כל משפט מוקלט פעם אחת ונשמר ב-`radio/cache/`.
- אפשר להחליף כל תסריט בהקלטה שלך או בשיר מולחן: תסריטים, "הקלטה משלי".
- `radio-admin/state.json` הוא מסד הנתונים. יש גיבוי מתגלגל של שבוע ב-`radio-admin/backup/`.
- תעבורה: כ-58MB לשעה לכל מאזין.

## פיתוח

    cd admin && pip install -r requirements.txt
    ADMIN_PASSWORD=local-dev-password TTS_PROVIDER=placeholder uvicorn app:app
    python -m unittest discover tests

בלי משתני R2 הקבצים נשמרים ב-`local-r2/`. `placeholder` משמיע צליל במקום קריינות.

## עיצוב

שני העמודים בשפה של האתר. `admin/static/style.css` הוא המקור, ועותק שלו נמצא ב-`vps/www/`. האייקונים נוצרים מאלה של האתר: `python radio/tools/art.py`.

## תקלות

    cd vps && docker compose ps
    docker compose logs --tail 50 liquidsoap sync icecast caddy

## עדכון אוטומטי של השרת

אחרי `setup-vps.sh` השרת בודק כל 10 דקות אם `radio/vps` השתנה ב-main ומתקין לבד (`update.sh`). מי שיכול לדחוף ל-main יכול להריץ קוד כ-root על השרת. יומן: `/var/log/radio-update.log`. ביטול: `rm /etc/cron.d/radio-update`.
