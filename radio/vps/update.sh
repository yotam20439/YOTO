#!/usr/bin/env bash
# רץ כל 10 דקות: אם radio/vps השתנה ב-GitHub, מוריד, בודק ומפעיל. אם הבדיקה נכשלת, השידור הקיים ממשיך כרגיל.
# יומן: /var/log/radio-update.log   ביטול: rm /etc/cron.d/radio-update
set -euo pipefail
main() {  # פונקציה אחת, כי הקובץ מחליף גם את עצמו באמצע הריצה
cd "$(dirname "$0")"
exec 9>/run/radio-update.lock; flock -n 9 || exit 0
REPO=yotam20439/YOTO
json=$(curl -fsS -m 30 "https://api.github.com/repos/$REPO/commits?path=radio/vps&sha=main&per_page=1")
sha=$(grep -m1 -oE '"sha": *"[0-9a-f]{40}"' <<< "$json" || true); sha=${sha%\"}; sha=${sha##*\"}
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || { echo "$(date -Is) no version from GitHub"; exit 1; }
[ "$sha" = "$(cat .version 2>/dev/null || true)" ] && exit 0
new=$(mktemp -d); trap 'rm -rf "$new"' EXIT
curl -fsSL -m 120 "https://github.com/$REPO/archive/$sha.tar.gz" | tar xz -C "$new" --strip-components=3 --wildcards '*/radio/vps/*'
[ -s "$new/docker-compose.yml" ] && [ -s "$new/radio.liq" ]
caddy=0; cmp -s Caddyfile "$new/Caddyfile" || caddy=1
cp -r "$new/." .   # קובץ .env לא נמצא ב-GitHub ולכן נשאר כמו שהוא
docker compose build -q
docker compose run --rm --no-deps -T liquidsoap liquidsoap --check /opt/radio/radio.liq
docker compose up -d
docker image prune -f > /dev/null
[ $caddy = 0 ] || docker compose restart caddy
echo "$sha" > .version
echo "$sha" > www/version.txt   # כדי לראות מבחוץ איזו גרסה רצה
echo "$(date -Is) updated to $sha"
}
main; exit
