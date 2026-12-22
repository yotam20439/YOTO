#!/usr/bin/env bash
# התקנה על Ubuntu/Debian נקי. מריצים מתוך התיקייה vps:  sudo bash setup-vps.sh
set -euo pipefail
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "צריך להריץ עם sudo"; exit 1; }
if ! command -v docker >/dev/null; then
  apt-get update && apt-get install -y curl ca-certificates
  curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh
fi
if [ ! -f .env ]; then
  umask 077
  gen() { od -An -tx1 -N24 /dev/urandom | tr -d ' \n'; }
  read -rp "דומיין [radio.myostudio.net]: " D
  read -rp "R2 endpoint (https://....r2.cloudflarestorage.com): " E
  read -rp "שם ה-bucket: " B
  read -rp "R2 Access Key ID (קריאה בלבד): " K
  read -rsp "R2 Secret Access Key (לא יוצג): " S; echo
  cat > .env <<EOF
RADIO_DOMAIN=${D:-radio.myostudio.net}
ICECAST_SOURCE_PASSWORD=$(gen)
ICECAST_ADMIN_PASSWORD=$(gen)
CONTROL_TOKEN=$(gen)
R2_ENDPOINT=$E
R2_BUCKET=$B
R2_ACCESS_KEY_ID=$K
R2_SECRET_ACCESS_KEY=$S
MAX_LISTENERS=200
EOF
fi
if command -v ufw >/dev/null; then ufw allow OpenSSH; ufw allow 80/tcp; ufw allow 443/tcp; ufw --force enable; fi
docker compose build
docker compose run --rm --no-deps -T liquidsoap liquidsoap --check /opt/radio/radio.liq
docker compose up -d
# עדכון אוטומטי מ-GitHub, באישור Yotam. לביטול: rm /etc/cron.d/radio-update
rm -f .version
printf 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n*/10 * * * * root bash %s/update.sh >> /var/log/radio-update.log 2>&1\n' "$PWD" > /etc/cron.d/radio-update
chmod 644 /etc/cron.d/radio-update
echo
echo "השידור עולה: https://$(grep ^RADIO_DOMAIN= .env | cut -d= -f2)/kids.mp3"
echo "להעתיק ל-Railway:  CONTROL_TOKEN=$(grep ^CONTROL_TOKEN= .env | cut -d= -f2)"
