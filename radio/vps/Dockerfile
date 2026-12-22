# אותן גרסאות שנבדקו: Liquidsoap 2.2.4, Icecast 2.4.4, rclone 1.60.1
FROM ubuntu:24.04
RUN apt-get update && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
      liquidsoap icecast2 rclone curl ca-certificates tzdata && rm -rf /var/lib/apt/lists/* \
 && useradd -u 10001 -m radio && mkdir -p /media && chown radio /media
COPY radio.liq icecast.xml.tmpl icecast.sh sync.sh /opt/radio/
RUN chmod 755 /opt/radio/*.sh && chmod 644 /opt/radio/radio.liq /opt/radio/icecast.xml.tmpl
USER radio
WORKDIR /opt/radio
