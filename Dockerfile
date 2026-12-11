# syntax=docker/dockerfile:1.4
# ============================================
# Optimized multi-stage build for production
# Requires Docker BuildKit (DOCKER_BUILDKIT=1)
#
# Toolchain: aube + node are installed via mise from mise.toml.
#
# Unlike the other Dockerfiles, this image does NOT use the ghcr.io/jdx/mise base
# image. It bundles all services in one container and needs php8.2-fpm, which is
# packaged for Debian bookworm; the mise image's OS does not ship php8.2. So we
# base on node:24-bookworm-slim and copy in a pinned mise binary from the `mise`
# stage instead.
#
# MISE_NO_HOOKS skips mise.toml's dev-only postinstall hook (no .git here).
# ============================================

# ============================================
# Stage: mise binary
# Downloaded once, copied into runtime-base and base.
# ============================================
FROM node:24-bookworm-slim AS mise
ARG TARGETARCH
# Pinned mise release. Update the version and both SHA-256 sums together; the
# sums are in https://mise.jdx.dev/v<version>/SHASUMS256.txt.
ARG MISE_VERSION=2026.5.15
# Fetch from mise.jdx.dev (Cloudflare), not GitHub Releases: on the GitLab SaaS
# arm64 runners the TLS handshake with GitHub's release asset host stalls until
# curl's 300 s default connect timeout. The short connect timeout plus retries
# turn such a stall into a quick retry.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && \
    rm -rf /var/lib/apt/lists/* && \
    case "$TARGETARCH" in \
      amd64) arch=x64;   sha256=1c47c32a2bf6d40ef48e31272335845cbeeaa5184883fc0222f8ad29a3594d6c ;; \
      arm64) arch=arm64; sha256=adbf15b370aac0075563c26bf20a868cc64e2d54edfdc9a1b29efffa597cc830 ;; \
      *) echo "unsupported TARGETARCH: $TARGETARCH" >&2; exit 1 ;; \
    esac && \
    curl -fsSL --connect-timeout 20 --max-time 300 --retry 5 --retry-all-errors \
      -o /tmp/mise.tar.gz \
      "https://mise.jdx.dev/v${MISE_VERSION}/mise-v${MISE_VERSION}-linux-${arch}.tar.gz" && \
    echo "${sha256}  /tmp/mise.tar.gz" | sha256sum -c - && \
    tar -xzf /tmp/mise.tar.gz -C /tmp && \
    install -m 0755 /tmp/mise/bin/mise /usr/local/bin/mise

# ============================================
# Stage: Runtime base with system dependencies
# This stage is cached and reused across builds
# Can be pre-built: docker build --target runtime-base -t freundebuch-runtime-base .
# ============================================
FROM node:24-bookworm-slim AS runtime-base

ENV MISE_NO_HOOKS=1
ENV MISE_DATA_DIR=/mise
ENV PATH="/mise/shims:${PATH}"
# Trust the copied mise.toml for all users so the mise shims run node/aube.
ENV MISE_TRUSTED_CONFIG_PATHS=/app

# Install nginx, supervisor, curl, gettext (for envsubst), and PHP-FPM with PostgreSQL extension
# Combined into single layer for caching
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        nginx supervisor curl ca-certificates gettext-base \
        php8.2-fpm php8.2-pgsql php8.2-xml php8.2-mbstring php8.2-curl && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* && \
    # Configure PHP-FPM to listen on TCP socket instead of Unix socket
    sed -i 's|listen = /run/php/php8.2-fpm.sock|listen = 127.0.0.1:9000|' /etc/php/8.2/fpm/pool.d/www.conf && \
    # Ensure PHP-FPM directory exists
    mkdir -p /run/php

# mise provides node + aube (see header for why it is not the mise base image).
COPY --from=mise /usr/local/bin/mise /usr/local/bin/mise

# ============================================
# Stage: SabreDAV PHP dependencies
# Runs in parallel with Node stages
# ============================================
FROM composer:2 AS sabredav-deps
WORKDIR /app
COPY apps/sabredav/composer.json apps/sabredav/composer.lock* ./
# Use cache mount for composer and ignore platform reqs (pdo_pgsql is in runtime image)
RUN --mount=type=cache,id=composer,target=/root/.composer/cache \
    composer install --no-dev --optimize-autoloader --no-interaction --ignore-platform-reqs

# ============================================
# Stage: Node base with aube (via mise)
# ============================================
FROM node:24-bookworm-slim AS base
ENV MISE_NO_HOOKS=1
ENV MISE_DATA_DIR=/mise
ENV PATH="/mise/shims:${PATH}"
# Trust the copied mise.toml for all users so the mise shims run node/aube.
ENV MISE_TRUSTED_CONFIG_PATHS=/app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/*
COPY --from=mise /usr/local/bin/mise /usr/local/bin/mise
WORKDIR /app

# ============================================
# Stage: Install dependencies
# Uses cache mount for the aube store - major speedup on rebuilds
# ============================================
FROM base AS deps

# Build toolchain for native modules. `aube ci` installs the full tree,
# including devDependencies, and testcontainers pulls ssh2 -> cpu-features,
# whose install script compiles a probe and fails with "Unable to detect
# compiler type" on a slim image. Only this builder stage needs it: the
# production stage runs `aube install --prod`, which prunes testcontainers
# away, so the runtime image stays without a compiler.
# Mirrors docker/Dockerfile.backend.prod, which installs the same three.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace configuration
COPY mise.toml ./
COPY aube-workspace.yaml package.json aube-lock.yaml ./

# Copy every workspace package.json: aube 2.x refuses a frozen install when a
# lockfile importer has no manifest.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# Install the toolchain pinned in mise.toml, then all JS dependencies.
RUN mise install
RUN --mount=type=cache,id=aube,target=/root/.local/share/aube/store \
    aube ci

# ============================================
# Stage: Build shared package
# ============================================
FROM deps AS shared-builder

COPY packages/shared ./packages/shared
RUN aube --filter @freundebuch/shared run build

# ============================================
# Stage: Build backend and migrations
# Runs in parallel with frontend-builder (both depend on shared-builder)
# ============================================
FROM shared-builder AS backend-builder

COPY apps/backend ./apps/backend
COPY database ./database
RUN aube --filter @freundebuch/backend run build && \
    aube run migrate:build

# ============================================
# Stage: Build MCP server
# Runs in parallel with backend-builder and frontend-builder
# ============================================
FROM backend-builder AS mcp-server-builder

COPY apps/mcp-server ./apps/mcp-server
RUN aube --filter @freundebuch/mcp-server run build

# ============================================
# Stage: Build frontend (static)
# Runs in parallel with backend-builder (both depend on shared-builder)
# ============================================
FROM shared-builder AS frontend-builder

COPY apps/frontend ./apps/frontend
# Build static frontend - PUBLIC_API_URL is empty for same-origin requests
ENV PUBLIC_API_URL=""
# Sentry DSN is passed as build arg (optional)
ARG PUBLIC_SENTRY_DSN=""
ENV PUBLIC_SENTRY_DSN=${PUBLIC_SENTRY_DSN}
RUN aube --filter @freundebuch/frontend run build

# ============================================
# Stage: Production runtime
# Based on runtime-base with all system deps pre-installed
# ============================================
FROM runtime-base AS production

WORKDIR /app

# Copy PHP-FPM pool configuration for logging
COPY docker/php-fpm-pool.conf /etc/php/8.2/fpm/pool.d/zz-logging.conf

# The pool config sends worker errors to stderr, but FPM's own master log is
# set in the [global] section and defaults to /var/log/php8.2-fpm.log. /var/log
# is root-owned 0755 and supervisord runs php-fpm as www-data, so FPM could not
# create the file and died at startup with "failed to open error_log" before
# serving a single DAV request. Point it at stderr too, which is where
# supervisord already forwards this program's output.
RUN sed -i 's#^error_log = .*#error_log = /proc/self/fd/2#' /etc/php/8.2/fpm/php-fpm.conf

# Copy workspace configuration for production dependencies
COPY mise.toml ./
COPY aube-workspace.yaml package.json aube-lock.yaml ./
# Every workspace manifest is needed for the frozen install (see deps stage);
# --filter-prod below keeps the install to backend, mcp-server and shared.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# Install the toolchain pinned in mise.toml, then production dependencies only.
#
# --disable-global-virtual-store is required, not an optimisation: by default
# aube symlinks node_modules into the shared store under ~/.cache/aube, i.e.
# /root/.cache here, and /root is 0700. supervisord runs backend, mcp-server
# and php-fpm as `node`, which therefore cannot traverse into the store and
# every import fails with ERR_MODULE_NOT_FOUND at startup. The flag
# materialises the packages inside /app/node_modules/.aube instead, which the
# chown below hands to `node` along with the rest of /app.
RUN mise install
RUN --mount=type=cache,id=aube,target=/root/.local/share/aube/store \
    aube install --prod --frozen-lockfile --disable-global-virtual-store \
      --filter-prod @freundebuch/backend \
      --filter-prod @freundebuch/mcp-server \
      --filter-prod @freundebuch/shared

# Copy built artifacts from parallel build stages
COPY --from=shared-builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=backend-builder /app/apps/backend/dist ./apps/backend/dist
COPY --from=mcp-server-builder /app/apps/mcp-server/dist ./apps/mcp-server/dist
COPY --from=frontend-builder /app/apps/frontend/build ./apps/frontend/build

# Copy compiled database migrations
COPY --from=backend-builder /app/database/dist ./database/dist

# Copy SabreDAV application
COPY --from=sabredav-deps /app/vendor ./apps/sabredav/vendor
COPY apps/sabredav/config ./apps/sabredav/config
COPY apps/sabredav/public ./apps/sabredav/public
COPY apps/sabredav/src ./apps/sabredav/src

# Copy nginx configuration template (will be processed by entrypoint)
COPY docker/nginx.conf.template /etc/nginx/nginx.conf.template
COPY docker/nginx-security-headers.conf /etc/nginx/security-headers.conf

# Copy entrypoint script and supervisor configuration
COPY docker/entrypoint.sh /entrypoint.sh
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
RUN chmod +x /entrypoint.sh && \
    mkdir -p /var/log/supervisor /app/uploads && \
    chown -R node:node /app /var/log/supervisor

# Expose port 80 (nginx)
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD curl -f http://localhost/health || exit 1

# Start via entrypoint (generates nginx config from template, then starts supervisord)
CMD ["/entrypoint.sh"]
