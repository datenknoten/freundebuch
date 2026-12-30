#!/bin/sh
set -e

# Default values for nginx logging configuration
export NGINX_ERROR_LOG_LEVEL="${NGINX_ERROR_LOG_LEVEL:-warn}"

# Handle access log configuration
# When "off", we can't append a log format - nginx rejects "off main"
# When a path is specified, use the "main" format
if [ "${NGINX_ACCESS_LOG:-off}" = "off" ]; then
    export NGINX_ACCESS_LOG_LINE="off"
else
    export NGINX_ACCESS_LOG_LINE="${NGINX_ACCESS_LOG} main"
fi

# Generated files go to /var/run (a tmpfs in docker-compose.prod.yml), so the
# container can run with a read-only root filesystem.
CONF_DIR=/var/run/nginx-conf
mkdir -p "$CONF_DIR" /run/php

# Proxies whose X-Forwarded-For nginx may believe: space-separated CIDRs of
# the reverse proxy in front of nginx (e.g. the subnet of the traefik Docker
# network). Empty or unset turns the realip module off, and rate limits key
# on the TCP peer. There is no default: trusting every private range would let
# any container or LAN peer forge X-Forwarded-For and dodge the rate limits.
export NGINX_REAL_IP_FROM="${NGINX_REAL_IP_FROM-}"
if [ -z "$NGINX_REAL_IP_FROM" ]; then
    # The include in the template must stay valid.
    echo "# realip off: NGINX_REAL_IP_FROM is empty" > "$CONF_DIR/real-ip.conf"
else
    {
        for cidr in $NGINX_REAL_IP_FROM; do echo "set_real_ip_from $cidr;"; done
        echo "real_ip_header X-Forwarded-For;"
        echo "real_ip_recursive on;"
    } > "$CONF_DIR/real-ip.conf"
fi

# Generate nginx config from template
envsubst '${NGINX_ACCESS_LOG_LINE} ${NGINX_ERROR_LOG_LEVEL}' \
    < /etc/nginx/nginx.conf.template > "$CONF_DIR/nginx.conf"

# Apply pending migrations before any service starts. `set -e` makes a failed
# migration exit the container rather than leave it serving requests against a
# schema the code does not match.
echo "Applying database migrations from /app/database/dist"
node /app/node_modules/node-pg-migrate/bin/node-pg-migrate.js \
    --decamelize \
    --migrations-dir /app/database/dist \
    up

# Start supervisord
exec /usr/bin/supervisord -c /etc/supervisor/conf.d/supervisord.conf
