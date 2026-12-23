# Nightly copy of the Myostudio database to Cloudflare R2 (Railway cron service "db-backup").
# The image's Postgres major version must match the live database (18), or pg_dump refuses to run.
FROM postgres:18-alpine
RUN apk add --no-cache aws-cli su-exec age
COPY backup.sh /usr/local/bin/myostudio-backup
RUN chmod 755 /usr/local/bin/myostudio-backup
ENTRYPOINT []
CMD ["/usr/local/bin/myostudio-backup"]
