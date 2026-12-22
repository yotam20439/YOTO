#!/bin/sh
# מוריד מ-R2 בלבד. קבצי השמע קודם, והלוח אחריהם ובהחלפה אטומית.
set -u
export RCLONE_CONFIG_R2_TYPE=s3 RCLONE_CONFIG_R2_PROVIDER="${R2_PROVIDER:-Cloudflare}" RCLONE_CONFIG_R2_ACL=private RCLONE_CONFIG_R2_NO_CHECK_BUCKET=true \
  RCLONE_CONFIG_R2_ENDPOINT="$R2_ENDPOINT" RCLONE_CONFIG_R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" RCLONE_CONFIG_R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY"
M="${MEDIA_DIR:-/media}"; mkdir -p "$M/plan" "$M/day" "$M/night"
once() {
  # max-delete: אם R2 נראה ריק בטעות, הספרייה המקומית לא נמחקת
  rclone copy "r2:$R2_BUCKET/radio" "$M" --exclude "plan/**" --fast-list --size-only --log-level ERROR &&
  rclone copyto "r2:$R2_BUCKET/radio/plan/plan.txt" "$M/plan/plan.new" --log-level ERROR &&
  [ -s "$M/plan/plan.new" ] && cp "$M/plan/plan.new" "$M/plan/.t" && mv "$M/plan/.t" "$M/plan/plan.txt" &&
  rclone sync "r2:$R2_BUCKET/radio" "$M" --exclude "plan/**" --fast-list --size-only --max-delete 40 --log-level ERROR &&
  date +%s > "$M/plan/last-sync"
}
[ "${1:-}" = once ] && { once; exit; }
while :; do once || echo "sync not complete yet, retrying" >&2; sleep "${SYNC_SECONDS:-120}"; done
