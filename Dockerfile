# syntax=docker/dockerfile:1.4
# ============================================
# Optimized multi-stage build for production
# Requires Docker BuildKit (DOCKER_BUILDKIT=1)
#
# The one published image: nginx with the built frontend, the backend, the MCP
# server and PHP-FPM for CalDAV/CardDAV under supervisord.
#
# Toolchain: aube + node are installed via mise from mise.toml.
#
# Every Node stage is Debian trixie, whose archive ships PHP 8.4: the same PHP
# as the `php` CI job. The apt pins are the trixie candidates; a Debian point
# release removes them from the archive, and the build then fails here until
# the pins move to the new candidates.
#
# MISE_NO_HOOKS skips mise.toml's dev-only postinstall hook (no .git here).
# ============================================

# ============================================
# Stage: mise binary
# Downloaded once, copied into runtime-base and base.
# ============================================
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS mise
ARG TARGETARCH
# Pinned mise release. Update the version and both SHA-256 sums together; the
# sums are in https://mise.jdx.dev/v<version>/SHASUMS256.txt.
ARG MISE_VERSION=2026.5.15
# pipefail, so a failing step of a pipe fails the build.
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
# Fetch from mise.jdx.dev (Cloudflare), not GitHub Releases: on the GitLab SaaS
# arm64 runners the TLS handshake with GitHub's release asset host stalls until
# curl's 300 s default connect timeout. The short connect timeout plus retries
# turn such a stall into a quick retry.
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl=8.14.1-2+deb13u7 ca-certificates=20250419+deb13u1 && \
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
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS runtime-base

ENV MISE_NO_HOOKS=1
ENV MISE_DATA_DIR=/mise
ENV PATH="/mise/shims:${PATH}"
# Trust the copied mise.toml for all users so the mise shims run node/aube.
ENV MISE_TRUSTED_CONFIG_PATHS=/app

# Install nginx, supervisor, curl, gettext (for envsubst), and PHP-FPM with PostgreSQL extension
# Combined into single layer for caching
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        nginx=1.26.3-3+deb13u12 supervisor=4.2.5-3 curl=8.14.1-2+deb13u7 \
        ca-certificates=20250419+deb13u1 gettext-base=0.23.1-2 \
        php8.4-fpm=8.4.29-1~deb13u1 php8.4-pgsql=8.4.29-1~deb13u1 php8.4-xml=8.4.29-1~deb13u1 \
        php8.4-mbstring=8.4.29-1~deb13u1 php8.4-curl=8.4.29-1~deb13u1 && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* && \
    # Configure PHP-FPM to listen on TCP socket instead of Unix socket
    sed -i 's|listen = /run/php/php8.4-fpm.sock|listen = 127.0.0.1:9000|' /etc/php/8.4/fpm/pool.d/www.conf && \
    # Ensure PHP-FPM directory exists
    mkdir -p /run/php

# mise provides node + aube at the versions of mise.toml.
COPY --from=mise /usr/local/bin/mise /usr/local/bin/mise

# ============================================
# Stage: SabreDAV PHP dependencies
# Runs in parallel with Node stages
# ============================================
FROM composer:2.10.3@sha256:2cf275428757e5435a667bfc0d038b14520ca02be2b1b70d44a05c8c19e2de48 AS sabredav-deps
WORKDIR /app
COPY apps/sabredav/composer.json apps/sabredav/composer.lock* ./
# Use cache mount for composer and ignore platform reqs (pdo_pgsql is in runtime image)
RUN --mount=type=cache,id=composer,target=/root/.composer/cache \
    composer install --no-dev --optimize-autoloader --no-interaction --ignore-platform-reqs

# ============================================
# Stage: Node base with aube (via mise)
# ============================================
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS base
ENV MISE_NO_HOOKS=1
ENV MISE_DATA_DIR=/mise
ENV PATH="/mise/shims:${PATH}"
# Trust the copied mise.toml for all users so the mise shims run node/aube.
ENV MISE_TRUSTED_CONFIG_PATHS=/app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates=20250419+deb13u1 && \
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
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3=3.13.5-1 \
    make=4.4.1-2 \
    g++=4:14.2.0-1 \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace configuration
COPY mise.toml ./
COPY aube-workspace.yaml package.json aube-lock.yaml ./

# Copy every workspace package.json: aube 2.x refuses a frozen install when a
# lockfile importer has no manifest.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/agent-evals/package.json ./packages/agent-evals/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# Install node and aube as pinned in mise.toml (not the git hooks or linters
# that the file also lists), then all JS dependencies.
RUN mise install node github:aubepkg/aube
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
# The release version, which Vite bakes into __APP_VERSION__. The pipeline
# passes it; semantic-release changes package.json only after the build, so
# nothing in the image reads it from there.
ARG VERSION=0.0.0-dev
ENV VERSION=$VERSION
# Build static frontend - PUBLIC_API_URL is empty for same-origin requests
ENV PUBLIC_API_URL=""
RUN aube --filter @freundebuch/frontend run build

# ============================================
# Stage: Production runtime
# Based on runtime-base with all system deps pre-installed
# ============================================
FROM runtime-base AS production

WORKDIR /app

# Copy PHP-FPM pool configuration for logging
COPY docker/php-fpm-pool.conf /etc/php/8.4/fpm/pool.d/zz-logging.conf

# The pool config sends worker errors to stderr, but FPM's own master log is
# set in the [global] section and defaults to /var/log/php8.4-fpm.log. The root
# filesystem of docker-compose.prod.yml is read-only, so FPM would die at
# startup with "failed to open error_log". Point it at stderr too, which is
# where supervisord forwards this program's output.
RUN sed -i 's#^error_log = .*#error_log = /proc/self/fd/2#' /etc/php/8.4/fpm/php-fpm.conf

# Copy workspace configuration for production dependencies
COPY mise.toml ./
COPY aube-workspace.yaml package.json aube-lock.yaml ./
# Every workspace manifest is needed for the frozen install (see deps stage);
# --filter-prod below keeps the install to backend, mcp-server and shared.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/agent-evals/package.json ./packages/agent-evals/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# Install node and aube as pinned in mise.toml, then production dependencies only.
#
# --disable-global-virtual-store is required, not an optimisation: by default
# aube symlinks node_modules into the shared store under ~/.cache/aube, i.e.
# /root/.cache here, and /root is 0700. supervisord runs backend and mcp-server
# as `node`, which therefore cannot traverse into the store and every import
# fails with ERR_MODULE_NOT_FOUND at startup. The flag
# materialises the packages inside /app/node_modules/.aube instead, which the
# chown below hands to `node` along with the rest of /app.
RUN mise install node github:aubepkg/aube
RUN --mount=type=cache,id=aube,target=/root/.local/share/aube/store \
    aube install --prod --frozen-lockfile --disable-global-virtual-store \
      --filter-prod @freundebuch/backend \
      --filter-prod @freundebuch/mcp-server \
      --filter-prod @freundebuch/shared

# At run time node is called directly: a mise shim writes its state into the
# home directory, which is read-only in docker-compose.prod.yml.
RUN ln -sf "$(mise where node)/bin/node" /usr/local/bin/node
ENV PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

# The release version, which the backend and the MCP server report at run time.
# Declared after the dependency install, so a new version reuses the layers above.
ARG VERSION=0.0.0-dev
ENV VERSION=$VERSION
ENV UPLOAD_DIR=/app/uploads/friends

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

# Copy nginx configuration template (the entrypoint renders it to /var/run)
COPY docker/nginx.conf.template /etc/nginx/nginx.conf.template
COPY docker/nginx-security-headers.conf /etc/nginx/security-headers.conf

# Copy entrypoint script and supervisor configuration
COPY docker/entrypoint.sh /entrypoint.sh
COPY docker/supervisord.conf /etc/supervisor/conf.d/supervisord.conf
# The friend photos live in /app/uploads/friends. docker-compose.prod.yml mounts
# a volume at /app/uploads, which takes this ownership when Docker fills it.
RUN chmod +x /entrypoint.sh && \
    mkdir -p /var/log/supervisor /app/uploads/friends && \
    chown -R node:node /app /var/log/supervisor

# Expose port 80 (nginx)
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD ["curl", "-f", "http://localhost/health"]

# Start via entrypoint (generates nginx config from template, then starts supervisord)
CMD ["/entrypoint.sh"]
