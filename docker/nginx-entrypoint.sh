#!/bin/sh
set -e

# Default values
export NGINX_ERROR_LOG_LEVEL="${NGINX_ERROR_LOG_LEVEL:-warn}"
export BACKEND_HOST="${BACKEND_HOST:-backend}"
export BACKEND_PORT="${BACKEND_PORT:-3000}"
export SABREDAV_HOST="${SABREDAV_HOST:-sabredav}"
export SABREDAV_PORT="${SABREDAV_PORT:-9000}"
export MCP_HOST="${MCP_HOST:-mcp-server}"
export MCP_PORT="${MCP_PORT:-3100}"

# Handle access log configuration
if [ "${NGINX_ACCESS_LOG:-off}" = "off" ]; then
    export NGINX_ACCESS_LOG_LINE="off"
else
    export NGINX_ACCESS_LOG_LINE="${NGINX_ACCESS_LOG} main"
fi

# Generated files go to /var/run (a tmpfs in docker-compose.prod.yml), so the
# container can run with a read-only root filesystem.
CONF_DIR=/var/run/nginx-conf
mkdir -p "$CONF_DIR"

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
envsubst '${NGINX_ACCESS_LOG_LINE} ${NGINX_ERROR_LOG_LEVEL} ${BACKEND_HOST} ${BACKEND_PORT} ${SABREDAV_HOST} ${SABREDAV_PORT} ${MCP_HOST} ${MCP_PORT}' \
    < /etc/nginx/nginx.conf.template > "$CONF_DIR/nginx.conf"

echo "Nginx configuration generated successfully"
