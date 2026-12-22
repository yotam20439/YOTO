#!/bin/sh
# הסיסמאות נכנסות בזמן ההפעלה, כדי שלא יישבו בקובץ. מותרות בהן אותיות וספרות בלבד.
set -eu
case "$ICECAST_SOURCE_PASSWORD$ICECAST_ADMIN_PASSWORD" in *[!A-Za-z0-9]*|"") echo "ICECAST passwords must be letters and digits" >&2; exit 1;; esac
umask 077
sed -e "s/@SOURCE@/$ICECAST_SOURCE_PASSWORD/" -e "s/@ADMIN@/$ICECAST_ADMIN_PASSWORD/" -e "s/@MAX_LISTENERS@/${MAX_LISTENERS:-200}/" \
  "$(dirname "$0")/icecast.xml.tmpl" > /tmp/icecast.xml
exec icecast2 -c /tmp/icecast.xml
