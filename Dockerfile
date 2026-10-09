# syntax=docker/dockerfile:1.4
# ============================================
# Optimized multi-stage build for production
# Requires Docker BuildKit (DOCKER_BUILDKIT=1)
#
# The one published image: nginx with the built frontend, the backend, the MCP
# server and PHP-FPM for CalDAV/CardDAV under supervisord.
#
# Toolchain: node + aube are installed via mise from mise.toml, but only in the
# builder stages, which start from ghcr.io/jdx/mise. The runtime copies finished
# trees from them, so it contains no mise and no aube. Its `node` is the one of
# the base image; keep that tag equal to the node version in mise.toml.
#
# Every Node stage is Debian trixie, whose archive ships PHP 8.4: the same PHP
# as the `php` CI job. The apt pins are the trixie candidates; a Debian point
# release removes them from the archive, and the build then fails here until
# the pins move to the new candidates.
#
# MISE_NO_HOOKS skips mise.toml's dev-only postinstall hook (no .git here).
# ============================================

# ============================================
# Stage: Runtime base with system dependencies
# This stage is cached and reused across builds
# Can be pre-built: docker build --target runtime-base -t freundebuch-runtime-base .
# ============================================
FROM node:24.24.0-trixie-slim@sha256:fc3d17e5f2086c620cceb5410af6a7b1e44e6e3079865fbd991101784c896fe6 AS runtime-base

# Install nginx, supervisor, curl, gettext (for envsubst), and PHP-FPM with PostgreSQL extension
# Combined into single layer for caching
# php8.4-fpm depends on `systemd | systemd-tmpfiles`, and apt picks the first
# alternative: full systemd plus its libraries, which nothing here runs.
# systemd-standalone-tmpfiles satisfies the dependency instead.
RUN apt-get update && \
    apt-get install -y --no-install-recommends \
        nginx=1.26.3-3+deb13u12 supervisor=4.2.5-3 curl=8.14.1-2+deb13u7 \
        ca-certificates=20250419+deb13u1 gettext-base=0.23.1-2 \
        php8.4-fpm=8.4.29-1~deb13u1 php8.4-pgsql=8.4.29-1~deb13u1 php8.4-xml=8.4.29-1~deb13u1 \
        php8.4-mbstring=8.4.29-1~deb13u1 php8.4-curl=8.4.29-1~deb13u1 \
        systemd-standalone-tmpfiles=257.13-1~deb13u1 && \
    apt-get clean && \
    rm -rf /var/lib/apt/lists/* && \
    # Configure PHP-FPM to listen on TCP socket instead of Unix socket
    sed -i 's|listen = /run/php/php8.4-fpm.sock|listen = 127.0.0.1:9000|' /etc/php/8.4/fpm/pool.d/www.conf && \
    # Ensure PHP-FPM directory exists
    mkdir -p /run/php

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
# Stage: Node toolchain (node + aube via mise)
# Shared by the build stages and prod-deps; never shipped.
# ============================================
FROM ghcr.io/jdx/mise:2026.5.15@sha256:0891efcc77f45dc1d65a0ec0041311f0f0679d8200f684c311aca740ad180cc6 AS toolchain
ENV MISE_NO_HOOKS=1
ENV MISE_DATA_DIR=/mise
ENV PATH="/mise/shims:${PATH}"
# Trust the copied mise.toml for all users so the mise shims run node/aube.
ENV MISE_TRUSTED_CONFIG_PATHS=/app
WORKDIR /app
COPY mise.toml ./
# Only node and aube, not the git hooks or linters that the file also lists.
RUN mise install node github:aubepkg/aube

# ============================================
# Stage: Install dependencies
# Uses cache mount for the aube store - major speedup on rebuilds
# ============================================
FROM toolchain AS deps

# Build toolchain for native modules. `aube ci` installs the full tree,
# including devDependencies, and testcontainers pulls ssh2 -> cpu-features,
# whose install script compiles a probe and fails with "Unable to detect
# compiler type" on a slim image. Only this builder stage needs it: prod-deps
# runs `aube install --prod`, which prunes testcontainers away.
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3=3.13.5-1 \
    make=4.4.1-2 \
    g++=4:14.2.0-1 \
    && rm -rf /var/lib/apt/lists/*

# Copy workspace configuration
COPY aube-workspace.yaml package.json aube-lock.yaml ./

# Copy every workspace package.json: aube 2.x refuses a frozen install when a
# lockfile importer has no manifest.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/agent-evals/package.json ./packages/agent-evals/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# Install all JS dependencies.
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
# Stage: Production dependencies
# Resolved on the mise toolchain, copied into the runtime as a finished tree.
# ============================================
FROM toolchain AS prod-deps

COPY aube-workspace.yaml package.json aube-lock.yaml ./
# Every workspace manifest is needed for the frozen install (see deps stage);
# --filter-prod below keeps the install to backend, mcp-server and shared.
COPY apps/backend/package.json ./apps/backend/
COPY apps/frontend/package.json ./apps/frontend/
COPY apps/mcp-server/package.json ./apps/mcp-server/
COPY packages/agent-evals/package.json ./packages/agent-evals/
COPY packages/danger/package.json ./packages/danger/
COPY packages/shared/package.json ./packages/shared/

# --disable-global-virtual-store is required, not an optimisation: with the
# global store, node_modules links into ~/.cache/aube, i.e. /root/.cache here.
# The runtime stage has no such path. The flag materialises the packages inside
# /app/node_modules/.aube, which the production stage copies with /app.
RUN --mount=type=cache,id=aube,target=/root/.local/share/aube/store \
    aube install --prod --frozen-lockfile --disable-global-virtual-store \
      --filter-prod @freundebuch/backend \
      --filter-prod @freundebuch/mcp-server \
      --filter-prod @freundebuch/shared

# ============================================
# Stage: Production runtime
# runtime-base plus finished trees from the builder stages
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

# Everything under /app belongs to `node`, which runs backend and mcp-server.
# Each COPY sets the owner itself: a `chown -R` in a later layer would store a
# second full copy of /app (about 240 MB) only to change the owner.

# Production dependencies, resolved in prod-deps. The tree is self-contained
# under /app (see that stage), so this runtime needs no mise or aube.
COPY --chown=node:node --from=prod-deps /app ./

# The release version, which the backend and the MCP server report at run time.
# Declared after the dependencies, so a new version reuses the layers above.
ARG VERSION=0.0.0-dev
ENV VERSION=$VERSION
ENV UPLOAD_DIR=/app/uploads/friends

# Copy built artifacts from parallel build stages
COPY --chown=node:node --from=shared-builder /app/packages/shared/dist ./packages/shared/dist
COPY --chown=node:node --from=backend-builder /app/apps/backend/dist ./apps/backend/dist
COPY --chown=node:node --from=mcp-server-builder /app/apps/mcp-server/dist ./apps/mcp-server/dist
COPY --chown=node:node --from=frontend-builder /app/apps/frontend/build ./apps/frontend/build

# Copy compiled database migrations
COPY --chown=node:node --from=backend-builder /app/database/dist ./database/dist

# Copy SabreDAV application
COPY --chown=node:node --from=sabredav-deps /app/vendor ./apps/sabredav/vendor
COPY --chown=node:node apps/sabredav/config ./apps/sabredav/config
COPY --chown=node:node apps/sabredav/public ./apps/sabredav/public
COPY --chown=node:node apps/sabredav/src ./apps/sabredav/src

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
    chown node:node /app /app/uploads /app/uploads/friends /var/log/supervisor

# Expose port 80 (nginx)
EXPOSE 80

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD ["curl", "-f", "http://localhost/health"]

# Start via entrypoint (generates nginx config from template, then starts supervisord)
CMD ["/entrypoint.sh"]
