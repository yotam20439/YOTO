#!/bin/sh
# Nightly copy of the Myostudio database to Cloudflare R2.
#
# 1. pg_dump of the whole live database (read only: pg_dump never changes anything).
# 2. A restore test: the copy is restored into a throwaway Postgres inside this container, and its row counts
#    are compared with the live database. A copy that doesn't restore is never uploaded.
# 3. Encrypt the copy (age, public key below). Only the private key opens it, and it is not on any server or in this
#    repo: Yotam keeps it. An unencrypted copy is never uploaded.
# 4. Upload to the private R2 bucket under backups/postgres/daily/, checked by size.
#    The first copy of each month is also kept under backups/postgres/monthly/.
# 5. Old copies are removed: only files this job made (backups/postgres/<daily|monthly>/myostudio-*.dump.age, and
#    the .dump files from before 23 Dec 2026, which weren't encrypted).
#
# To restore: download a .dump.age file and run
#   age -d -i myostudio-backup-key.txt -o myostudio.dump myostudio-<date>.dump.age
#   pg_restore --clean --if-exists --no-owner --no-acl -d "<DATABASE_URL>" myostudio.dump
#
# Needs: DATABASE_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
# Optional: KEEP_DAILY (default 3), KEEP_MONTHLY (default 0: no monthly copies), BACKUP_PREFIX (default backups/postgres).
set -eu

: "${DATABASE_URL:?missing}" "${R2_ACCOUNT_ID:?missing}" "${R2_ACCESS_KEY_ID:?missing}" "${R2_SECRET_ACCESS_KEY:?missing}" "${R2_BUCKET:?missing}"
KEEP_DAILY="${KEEP_DAILY:-3}"
KEEP_MONTHLY="${KEEP_MONTHLY:-0}"
PREFIX="${BACKUP_PREFIX:-backups/postgres}"
# the public half of the backup key: it can only lock, so it is fine for it to be public
AGE_RECIPIENT="${AGE_RECIPIENT:-age1tds3uae5evh7n9htkcndkzs9ts20amjhthd3cqt8qpucn0rqhc8scx7ahg}"

export AWS_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" AWS_DEFAULT_REGION=auto
# R2 doesn't take the newer default checksum headers of aws-cli
export AWS_REQUEST_CHECKSUM_CALCULATION=when_required AWS_RESPONSE_CHECKSUM_VALIDATION=when_required
EP="https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com"
s3() { aws --endpoint-url "$EP" s3 "$@"; }
s3api() { aws --endpoint-url "$EP" s3api "$@"; }
log() { echo "backup: $*"; }

t0=$(date +%s)
stamp=$(date -u +%Y-%m-%dT%H%MZ)
month=$(date -u +%Y-%m)
work=$(mktemp -d /tmp/backup.XXXXXX)
dump="$work/myostudio-$stamp.dump"
cleanup() {
  [ -f "$work/pg/postmaster.pid" ] && su-exec postgres pg_ctl -D "$work/pg" -m immediate stop >/dev/null 2>&1 || true
  rm -rf -- "$work"
}
trap cleanup EXIT

# 1. the copy
log "dumping the live database"
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" -f "$dump"
size=$(stat -c %s "$dump")
log "dump done: $size bytes"
[ "$size" -gt 100000 ] || { log "FAILED: the dump is too small"; exit 1; }
tables=$(pg_restore --list "$dump" | grep -c " TABLE DATA public ")
log "dump holds $tables tables"

# 2. restore test in a throwaway Postgres in this container
log "restore test"
mkdir -p "$work/pg" "$work/sock"
chown -R postgres "$work"
chmod 700 "$work/pg"
su-exec postgres initdb -D "$work/pg" -A trust -U postgres --no-locale -E UTF8 >/dev/null
su-exec postgres pg_ctl -D "$work/pg" -o "-c listen_addresses='' -k $work/sock" -w start >/dev/null
su-exec postgres createdb -h "$work/sock" -U postgres restore_test
su-exec postgres pg_restore -h "$work/sock" -U postgres -d restore_test --no-owner --no-acl --exit-on-error "$dump"
restored_tables=$(psql -h "$work/sock" -U postgres -d restore_test -Atc "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
live_tables=$(psql "$DATABASE_URL" -Atc "select count(*) from information_schema.tables where table_schema='public' and table_type='BASE TABLE'")
log "tables: $restored_tables restored, $live_tables live"
[ "$restored_tables" -ge "$live_tables" ] || { log "FAILED: tables missing after restore"; exit 1; }
for t in users cards library sources yoto_tokens; do
  r=$(psql -h "$work/sock" -U postgres -d restore_test -Atc "select count(*) from $t")
  l=$(psql "$DATABASE_URL" -Atc "select count(*) from $t")
  log "$t: $r restored, $l live"
  # the live site keeps changing during the copy; far fewer rows than live means something went wrong
  [ "$r" -gt 0 ] || [ "$l" -eq 0 ] || { log "FAILED: $t is empty after restore"; exit 1; }
  [ $((r * 10)) -ge $((l * 9)) ] || { log "FAILED: $t has too few rows after restore"; exit 1; }
done
su-exec postgres pg_ctl -D "$work/pg" -m fast -w stop >/dev/null
log "restore test passed"

# 3. encrypt; from here on only the encrypted file exists
age -r "$AGE_RECIPIENT" -o "$dump.age" "$dump"
[ "$(head -c 21 "$dump.age")" = "age-encryption.org/v1" ] || { log "FAILED: the copy is not encrypted"; exit 1; }
rm -f -- "$dump"
dump="$dump.age"
size=$(stat -c %s "$dump")
log "encrypted: $size bytes"

# 4. upload, checked by size
key="$PREFIX/daily/myostudio-$stamp.dump.age"
log "uploading to $key"
s3 cp "$dump" "s3://$R2_BUCKET/$key" --only-show-errors --content-type application/octet-stream
remote=$(s3api head-object --bucket "$R2_BUCKET" --key "$key" --query ContentLength --output text)
[ "$remote" = "$size" ] || { log "FAILED: uploaded size $remote, expected $size"; exit 1; }
log "uploaded and checked: $remote bytes"

mkey="$PREFIX/monthly/myostudio-$month.dump.age"
if [ "$KEEP_MONTHLY" -gt 0 ] && ! s3api head-object --bucket "$R2_BUCKET" --key "$mkey" >/dev/null 2>&1; then
  # a plain server-side copy (aws s3 cp asks for tags, which R2 doesn't have)
  s3api copy-object --bucket "$R2_BUCKET" --copy-source "$R2_BUCKET/$key" --key "$mkey" >/dev/null
  log "kept as this month's copy: $mkey"
fi

# 5. keep the newest copies; only this job's own files are ever removed
prune() {
  dir="$PREFIX/$1/myostudio-"; keep=$2
  s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$dir" --query 'Contents[].Key' --output text \
    | tr '\t' '\n' | grep -E "^${dir}[0-9TZ-]+\.dump(\.age)?\$" | sort -r | tail -n +"$((keep + 1))" \
    | while read -r old; do s3 rm "s3://$R2_BUCKET/$old" --only-show-errors && log "removed old copy $old"; done
}
prune daily "$KEEP_DAILY"
prune monthly "$KEEP_MONTHLY"

total=$(s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "$PREFIX/" --query '[length(Contents[]), sum(Contents[].Size)]' --output text)
log "now in R2 under $PREFIX/: $total (files, bytes)"
# sizes are listed page by page, so add them up here
all=$(s3api list-objects-v2 --bucket "$R2_BUCKET" --query 'Contents[].Size' --output text | tr '\t' '\n' | awk '{s+=$1} END {printf "%.0f", s}')
log "whole bucket: $all bytes"
app=$(s3api list-objects-v2 --bucket "$R2_BUCKET" --prefix "backups/db-" --query 'Contents[].Key' --output text | tr '\t' '\n' | grep -c '\.ysb$' || true)
log "the site's own encrypted daily copies (backups/db-*.ysb): $app"
log "done in $(( $(date +%s) - t0 ))s"
