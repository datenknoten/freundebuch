# Self-Hosting Freundebuch

Everything you need to run Freundebuch on your own server. This is the operations
counterpart to [architecture.md](./architecture.md) — that one explains how the
pieces fit together, this one explains how to run them.

## What you're deploying

One application image plus PostgreSQL 18 with PostGIS 3.6. Each release
publishes `registry.gitlab.com/datenknoten/freundebuch` for amd64 and arm64
with the tags `X.Y.Z` and `latest`. Pin `VERSION` to a full version rather than
tracking `latest`, so upgrades are something you choose. The compose file uses
`imresamu/postgis:18-3.6.1-trixie` for the database, picked for its arm64
builds.

The `app` container runs under supervisord:

| Process | Role |
|---------|------|
| nginx | Reverse proxy and the built frontend |
| backend | Hono API and Better Auth |
| mcp-server | MCP endpoint for AI assistants (`/mcp`) |
| php-fpm | CalDAV/CardDAV (SabreDAV) |

Its entrypoint applies the pending migrations before supervisord starts, and
exits if they fail. The container runs with a read-only root filesystem and
only the capabilities that supervisord, nginx and PHP-FPM need. The image
brings no database: `docker-compose.prod.yml` adds one, or point `DATABASE_URL`
at your own.

The OSM address import has no published image. Compose builds it from the
repository under the `import` profile.

## Before you start

- A domain with TLS. Passkeys and the MCP OAuth flow both require HTTPS on a
  stable origin — neither works over plain HTTP or a bare IP.
- Docker with Compose v2.
- Something that terminates TLS and forwards to `127.0.0.1:8080` with
  `X-Forwarded-Proto` and `X-Forwarded-For`.

## Compose files

`docker-compose.prod.yml` runs the full stack and publishes nginx on
`127.0.0.1:8080` (`HTTP_BIND`, `HTTP_PORT`). Put any HTTPS reverse proxy in
front of it. With [Caddy](https://caddyserver.com), this is the whole
configuration:

```
freundebuch.example.com {
	reverse_proxy 127.0.0.1:8080
}
```

- **Proxy on the same host.** Nothing to configure. The proxy reaches nginx
  through the gateway of the `edge` network, and `NGINX_REAL_IP_FROM` defaults
  to that address, `172.31.250.1/32`. When the subnet collides with a network on
  your host, change `EDGE_SUBNET` and `NGINX_REAL_IP_FROM` together.
- **Proxy on another host.** Publish nginx with `HTTP_BIND=0.0.0.0` and set
  `NGINX_REAL_IP_FROM` to the address of that proxy. Let only the proxy reach
  the port.
- **Traefik.** Add the overlay, which needs Docker Compose 2.24.4 or newer. It
  attaches the app to the external `traefik` network, sets the router labels and
  publishes no port. `NGINX_REAL_IP_FROM` is then required: the CIDR of the
  `traefik` network. The overlay expects the entrypoints `web` and `websecure`,
  the certificate resolver `letsencrypt` and the external network `traefik`.
  Edit its labels if your Traefik uses other names.

  ```bash
  curl -fsSLO https://gitlab.com/datenknoten/freundebuch/-/raw/main/docker-compose.traefik.yml
  docker compose -f docker-compose.prod.yml -f docker-compose.traefik.yml up -d
  ```

Set upstream, so you do not have to:

- `ENV: production` **and** `NODE_ENV: production`. The backend's config reads
  `ENV`; without it you get development logs and reset links in the debug log.
  `NODE_ENV` is Node's own switch. Neither replaces the other.
- `TRUST_PROXY: "true"`, because nginx always fronts the backend. Drop it only
  if you expose the backend directly.
- `TRUSTED_PROXY_HOPS: "1"`. This is correct behind any proxy, because nginx
  resolves the client and appends it to `X-Forwarded-For`. Raise it only if you
  delete `NGINX_REAL_IP_FROM` from the compose file.
- The backend and the MCP server read the same `BETTER_AUTH_SECRET` and
  `BETTER_AUTH_URL`.
- `WEBAUTHN_RP_ID` has no default, and compose refuses to start without it. The
  fallback of the backend is `localhost`, and browsers reject every passkey
  registration for that on an https origin.

## Configuration

[`.env.production.example`](../.env.production.example) has the variables that
most instances need. ([`.env.example`](../.env.example) is for development only.)
All variables that matter in production:

### Compose and Node

| Variable | Required | Notes |
|----------|----------|-------|
| `PUBLIC_HOST` | yes | Bare domain, e.g. `freundebuch.example.com` (no scheme, no port), like `WEBAUTHN_RP_ID`. `docker-compose.prod.yml` derives `FRONTEND_URL`, `BACKEND_URL` and the default `BETTER_AUTH_URL` from it (the Traefik overlay also its router rules) and refuses to start without it |
| `NODE_ENV` | yes | `production`; compose sets it. Separate from `ENV` and **not interchangeable with it**: `NODE_ENV` is Node's own switch, which package managers use to prune devDependencies and libraries use to pick dev-only warnings and slow paths |

### Backend

<!-- generated:backend-env:start -->
| Variable | Default | Required | Notes |
|---|---|---|---|
| `DATABASE_URL` | — | yes | Set by compose from `POSTGRES_*`. For an external database, set it to that database's URL; it then also reaches every process of the app and `osm-import`. Compose still requires `POSTGRES_PASSWORD` (any value) and still starts the bundled `postgres` container, which then stays unused. Must start with `postgres://` or `postgresql://`; validated at boot |
| `BETTER_AUTH_SECRET` | — | yes | **At least 32 characters**, and it must not contain `change-this`, `your-secret`, or `REPLACE`: the config schema rejects placeholder secrets. `openssl rand -base64 48` is fine. Not rotatable without user-visible loss, see [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret) |
| `ENV` | `development` | yes | `production`. This is the one the backend's config reads; unset, you get development behaviour (pretty-printed logs, `development` as the Sentry environment, password-reset URLs in the debug log) |
| `FRONTEND_URL` | `http://localhost:5173` | yes | Your public HTTPS origin. Also the Better Auth trusted origin. Set by compose from `PUBLIC_HOST` |
| `BACKEND_URL` | `http://localhost:3000` | yes | Same origin: everything is served from one host behind nginx. Set by compose from `PUBLIC_HOST` |
| `BETTER_AUTH_URL` | — | no | Needed for MCP OAuth: your public HTTPS origin; compose defaults it to `https://$PUBLIC_HOST`. Leave it unset or keep it equal to that. See [Connecting AI assistants](#connecting-ai-assistants-mcp) |
| `WEBAUTHN_RP_ID` | — | yes | Bare domain, e.g. `freundebuch.example.com` (no scheme, no port). Only passkeys read it, but `docker-compose.prod.yml` requires it because the fallback (`localhost`) fails unnoticed until a user tries to register one |
| `TRUST_PROXY` | `false` | no | `true` behind a proxy, so rate limiting uses the real client IP from `X-Forwarded-For` |
| `TRUSTED_PROXY_HOPS` | `1` | no | How many proxies front the app; the client is that many entries from the right of `X-Forwarded-For`. `1` is right whenever nginx resolves the client itself (see [nginx](#nginx)). Only raise it when realip is off, e.g. `2` for Traefik → nginx |
| `DATABASE_POOL_MIN` | `2` | no | Minimum size of the database pool; see [Connection budget](#connection-budget) |
| `DATABASE_POOL_MAX` | `10` | no | Maximum size of the database pool; see [Connection budget](#connection-budget) |
| `DATABASE_CONNECTION_TIMEOUT_MS` | `5000` | no | How long to wait for a new database connection |
| `DATABASE_IDLE_TIMEOUT_MS` | `30000` | no | When an idle pooled connection is closed |
| `DATABASE_STATEMENT_TIMEOUT_MS` | `30000` | no | Longest run time of one SQL statement |
| `PORT` | `3000` | no | HTTP port of the backend; the image sets it, and nginx expects it |
| `NOMINATIM_CONTACT_EMAIL` | — | no | Recommended: OSM's usage policy wants a contact address; without one, geocoding may get rate-limited |
| `OVERPASS_API_URL` | `https://overpass-api.de/api/interpreter` | no | Overpass endpoint for the address lookup |
| `OVERPASS_FALLBACK_URL` | `https://overpass.kumi.systems/api/interpreter` | no | Overpass endpoint used when the first one fails |
| `LOG_LEVEL` | `info` | no | Log verbosity |
| `SENTRY_DSN` | — | no | Backend error tracking, off when unset. `docker-compose.prod.yml` does not pass it on. The privacy page follows only `SENTRY_TUNNEL_DSN`, so tell your users if you set this one |
| `SENTRY_TUNNEL_DSN` | — | no | Browser error reporting: the frontend's public Sentry DSN. When set, the browser starts Sentry (errors, traces, 10 % session replay) through `/api/sentry-tunnel`, and the privacy page lists Sentry. Unset: no browser Sentry |
| `CREDENTIALS_ENCRYPTION_KEY` | — | no | Recommended: dedicated key (≥ 32 characters, e.g. `openssl rand -hex 32`) for the notification credentials at rest. Unset, they are keyed by `BETTER_AUTH_SECRET`. See [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret) |
| `CREDENTIALS_ENCRYPTION_KEY_PREVIOUS` | — | no | The old `CREDENTIALS_ENCRYPTION_KEY`, read-only during a key rotation, until the boot backfill has re-encrypted everything |
| `POSTGIS_ADDRESS_ENABLED` | `false` | no | Turn on only after running the OSM import, see [postgis-address-autocomplete.md](./postgis-address-autocomplete.md) |
| `POSTGIS_ADDRESS_DACH_ONLY` | `true` | no | Limit the local address data to Germany, Austria and Switzerland |
| `SMTP_HOST` | — | no | Needed for password reset: hostname of your SMTP relay. **Without it no mail is ever sent**: "forgot password" still answers 200, but the reset link only reaches the log, and only outside production |
| `SMTP_PORT` | — | no | Defaults to `587` (`465` when `SMTP_SECURE=true`) |
| `SMTP_USER` | — | no | For authenticated relays; omit it for an unauthenticated relay on your own network |
| `SMTP_PASSWORD` | — | no | Password for `SMTP_USER` |
| `SMTP_FROM` | — | no | Envelope sender, e.g. `Freundebuch <no-reply@example.com>`. Defaults to `no-reply@<FRONTEND_URL host>`, which many relays reject, so set it |
| `SMTP_SECURE` | `false` | no | `true` for implicit TLS (port 465). `false` connects in the clear and upgrades via STARTTLS, which is what 587 expects. The upgrade is mandatory unless `SMTP_HOST` is `localhost`, `127.0.0.1` or `::1`: a relay that cannot do STARTTLS makes the send fail |
| `ALLOW_SIGNUP` | `false` | no | The first account can always register, then registration closes: `POST /api/auth/sign-up/email` returns 403 `SIGNUP_DISABLED` and the frontend hides the register link. `true` keeps registration open. Existing accounts are unaffected |
| `DEMO_MODE` | `false` | no | For a public demo with one shared account. `true` shows a banner and refuses with 403 `DEMO_MODE`: registration, changes to the password, email and account, account deletion, the session list, session revocation, password reset and verification mails, passkey registration, change and removal, creating, changing and testing notification channels, and photo uploads. The banner says that the data resets regularly; install a reset job such as `scripts/demo-reset.sh` yourself |
<!-- generated:backend-env:end -->

### nginx

| Variable | Required | Notes |
|----------|----------|-------|
| `HTTP_BIND` / `HTTP_PORT` | no | Where compose publishes nginx: `127.0.0.1` and `8080` by default. The Traefik overlay publishes no port |
| `EDGE_SUBNET` | no | Subnet of the network that nginx is published on, `172.31.250.0/24` by default. Change it together with `NGINX_REAL_IP_FROM` |
| `NGINX_REAL_IP_FROM` | with the Traefik overlay | Space-separated CIDRs of the proxies in front of nginx, whose `X-Forwarded-For` it may believe. `docker-compose.prod.yml` defaults to the gateway of the edge network, `172.31.250.1/32`, which fits a proxy on the same host. Empty in the image unless set. nginx then rewrites `$remote_addr` to the real client, which is what the auth/DAV/MCP rate-limit zones key on and what it appends to `X-Forwarded-For` for the backend. With Traefik, find the CIDR with `docker network inspect traefik --format '{{(index .IPAM.Config 0).Subnet}}'`. Only the edge proxy may reach the app container on that network: any other container in that subnet can forge client addresses. An empty value turns realip off — then raise `TRUSTED_PROXY_HOPS` accordingly |
| `NGINX_ACCESS_LOG` | no | `off` by default; set a path such as `/dev/stdout` to enable |
| `NGINX_ERROR_LOG_LEVEL` | no | `warn` by default |

### MCP server

<!-- generated:mcp-env:start -->
| Variable | Default | Required | Notes |
|---|---|---|---|
| `DATABASE_URL` | — | yes | The same database as the backend |
| `ENV` | — | yes | `production`. No default: the MCP server refuses to boot without it, deliberately |
| `BETTER_AUTH_SECRET` | — | yes | The same value as the backend's. It co-locates a Better Auth instance that reads the OAuth signing keys and can create the first one |
| `BETTER_AUTH_URL` | — | yes | The same value as the backend's. The MCP server refuses to boot in production without it: otherwise it would build the OAuth challenge URL from the client-supplied `Host` header. `docker-compose.prod.yml` sets it from `PUBLIC_HOST` |
| `MCP_PORT` | `3100` | no | HTTP port of the MCP server; the image sets it, and nginx expects it |
| `LOG_LEVEL` | `info` | no | Log verbosity |
| `DATABASE_POOL_MIN` | `1` | no | The same value as the backend's |
| `DATABASE_POOL_MAX` | `5` | no | The same value as the backend's |
| `DATABASE_CONNECTION_TIMEOUT_MS` | `5000` | no | The same value as the backend's |
| `DATABASE_IDLE_TIMEOUT_MS` | `30000` | no | The same value as the backend's |
| `DATABASE_STATEMENT_TIMEOUT_MS` | `30000` | no | The same value as the backend's |
| `FRONTEND_URL` | `http://localhost:5173` | no | The same value as the backend's |
| `BACKEND_URL` | `http://localhost:3000` | no | The same value as the backend's |
| `WEBAUTHN_RP_ID` | — | no | The same value as the backend's |
| `SMTP_HOST` | — | no | The same value as the backend's |
| `SMTP_PORT` | — | no | The same value as the backend's |
| `SMTP_USER` | — | no | The same value as the backend's |
| `SMTP_PASSWORD` | — | no | The same value as the backend's |
| `SMTP_FROM` | — | no | The same value as the backend's |
| `SMTP_SECURE` | `false` | no | The same value as the backend's |
| `OVERPASS_API_URL` | `https://overpass-api.de/api/interpreter` | no | The same value as the backend's |
| `OVERPASS_FALLBACK_URL` | `https://overpass.kumi.systems/api/interpreter` | no | The same value as the backend's |
| `NOMINATIM_CONTACT_EMAIL` | — | no | The same value as the backend's |
| `POSTGIS_ADDRESS_ENABLED` | `false` | no | The same value as the backend's |
| `POSTGIS_ADDRESS_DACH_ONLY` | `true` | no | The same value as the backend's |
<!-- generated:mcp-env:end -->

### Database

`POSTGRES_PASSWORD` has no default and must be set. `POSTGRES_DB` and
`POSTGRES_USER` both default to `freundebuch`.

### Rotating `BETTER_AUTH_SECRET`

Notification-channel credentials (Telegram bot token, Matrix access token,
Discord webhook URL) are encrypted at rest with a key derived from
`BETTER_AUTH_SECRET`. The secret never enters the database, so **rotating it
makes those stored credentials undecryptable.** Nothing crashes: the channel
list keeps loading and shows `****` instead of the usual last-4 hint, but test
messages and the daily digest fail until each affected user re-enters the
credential under *Profile → Notifications*.

So rotate only when you mean to — a leaked secret, say — and tell your users to
re-save their channels afterwards.

The secret also encrypts the OAuth signing keys in `auth.jwks`. After a
rotation the backend cannot sign MCP access tokens until you delete the old
keys with `DELETE FROM auth.jwks;`. The next token request creates a new key;
connected MCP clients get a new access token with their refresh token.
Set the new value in `.env`, then restart the app.

To decouple the two, set `CREDENTIALS_ENCRYPTION_KEY` on the backend
(`openssl rand -hex 32`). On the next start the backend re-encrypts every
stored credential under that key. From then on, rotating `BETTER_AUTH_SECRET`
no longer affects stored credentials. The dedicated key rotates without loss:

1. Move the current value to `CREDENTIALS_ENCRYPTION_KEY_PREVIOUS`.
2. Set a new `CREDENTIALS_ENCRYPTION_KEY` and restart the backend. The boot
   backfill re-encrypts every credential under the new key.
3. Remove `CREDENTIALS_ENCRYPTION_KEY_PREVIOUS` and restart again.

Keep the key in a password manager or secret store: without it, the stored
credentials are lost just as they are after an unprepared secret rotation.

## Connection budget

Postgres's default `max_connections` is 100 and the compose files do not raise
it, so the pools have to fit. With the shipped defaults:

| Consumer | Connections | Where it comes from |
|----------|-------------|---------------------|
| Backend, main pool | up to 10 | `DATABASE_POOL_MAX`, default `10` in `docker-compose.prod.yml` |
| Backend, Better Auth pool | up to 5 | Better Auth needs `search_path=auth`, so it gets its own pool at half the main sizes — `max(2, ⌊DATABASE_POOL_MAX/2⌋)` (`apps/backend/src/lib/auth.ts`) |
| MCP server, main pool | up to 10 | The same `DATABASE_POOL_MAX` |
| MCP server, Better Auth pool | up to 5 | It co-locates the backend's Better Auth instance to validate OAuth tokens, so the same halved pool is built |
| SabreDAV | up to 20 | One non-persistent PDO connection per busy PHP-FPM worker, and `pm.max_children = 20` (`docker/php-fpm-pool.conf`) |
| **Total** | **≈ 50** | of 100, three of which Postgres reserves for superusers |

That leaves room for `psql`, `pg_dump` and a migration run.
`DATABASE_POOL_MIN`/`DATABASE_POOL_MAX` are read by the backend **and** the MCP
server, so setting `DATABASE_POOL_MAX: 20` gives you 30 backend + 30 MCP + 20
SabreDAV = 80.

The budget assumes exactly one app container — see
[ADR 0004](./decisions/0004-single-instance-deployment.md).

## First run

```bash
curl -fsSLO https://gitlab.com/datenknoten/freundebuch/-/raw/main/docker-compose.prod.yml
curl -fsSL -o .env https://gitlab.com/datenknoten/freundebuch/-/raw/main/.env.production.example
```

Fill in every `REQUIRED` line of `.env`, then start the stack:

```bash
docker compose -f docker-compose.prod.yml up -d
```

Open your domain and register the first account. Registration then closes,
unless you set `ALLOW_SIGNUP=true`.

Migrations run automatically: the entrypoint of the app applies the compiled
migrations from `database/dist` before it starts any process. A failed
migration stops the container.

To run them by hand anyway — say, to see the SQL before it lands:

```bash
docker compose -f docker-compose.prod.yml run --rm --entrypoint node app \
  /app/node_modules/node-pg-migrate/bin/node-pg-migrate.js \
  --decamelize --migrations-dir /app/database/dist up
```

## Upgrading

**Take a database dump first** (see [Backups](#backups)) — migrations are
applied automatically and some drop columns.

```bash
# Pin VERSION in .env to the release you want, then:
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

The new container applies the migrations before it serves requests.

### Upgrading to 8.0.0: one image

Release 8.0.0 replaces the images `freundebuch/{nginx,backend,mcp-server,sabredav,osm-import,all-in-one}`
with the one image `registry.gitlab.com/datenknoten/freundebuch`.

1. Back up the database and the uploads volume ([Backups](#backups)).
2. Download `docker-compose.prod.yml` again, and the Traefik overlay when you use
   it. Your `.env` and your volumes stay.
3. Run `docker compose -f docker-compose.prod.yml down --remove-orphans`.
4. Run `docker compose -f docker-compose.prod.yml up -d`.

Also note:

- Only the tags `X.Y.Z` and `latest` exist. Series tags such as `7` or `7.0` are
  gone; change `VERSION` in `.env` when it holds one.
- The OSM import builds from source. Set `OSM_IMPORT_REF=vX.Y.Z` to build your
  release.
- Images are no longer signed and carry no SBOM.
- The MCP server now reads the same `DATABASE_POOL_MAX` as the backend
  ([Connection budget](#connection-budget)).

Starting with the release after 6.0.0, registration closes once an account
exists, and `DISABLE_SIGNUP` is ignored. Download `docker-compose.prod.yml`
again before you upgrade: older copies do not pass `ALLOW_SIGNUP` to the
backend. Set `ALLOW_SIGNUP=true` to keep registration open. Without the Traefik
overlay, delete `NGINX_REAL_IP_FROM` from `.env`: the old value was the CIDR of
the `traefik` network and overrides the new default for a proxy on the same
host. `docker-compose.prod.yml` no longer contains the Traefik setup: Traefik
users must add `-f docker-compose.traefik.yml` to every command.

Two migrations refuse to run on data they cannot interpret rather than guessing:
`1779668000000_lowercase-emails` aborts if two accounts differ only in email
case, and `1779668100000_unify-user-identity` aborts if either user table has a
row the other cannot match. Both need a manual decision — see
[ADR 0003](./decisions/0003-single-identity-anchored-on-auth-users.md).

The migration `1797151461443_replace-oauth-tables-for-oauth-provider` (better-auth
1.7) deletes all registered MCP OAuth clients, tokens and consents. Every
connected AI assistant registers again on its next connection, and each user
approves it once more. The nginx templates changed in the same release: if you
keep your own nginx config, copy the `/.well-known/oauth-*` blocks again.

Releases are cut by semantic-release on every merge to `main`, so versions move
quickly. [CHANGELOG.md](../CHANGELOG.md) is the authoritative list of what
changed, and releases live at
<https://gitlab.com/datenknoten/freundebuch/-/releases>.

**Registry move:** images moved from `ghcr.io/datenknoten/freundebuch-<svc>` to
`registry.gitlab.com/datenknoten/freundebuch`. The ghcr.io tags stay but
receive no new releases; copy `docker-compose.prod.yml` again before pulling
the next version.

## Connecting AI assistants (MCP)

The MCP endpoint is `https://your-domain/mcp`, speaking Streamable HTTP. Two ways
to authenticate:

- **App password (Basic auth)** — works everywhere, no extra configuration.
  Create one under *Profile → App Passwords*.
- **OAuth 2.1** — required by remote connectors such as claude.ai, which
  register themselves dynamically and will not accept a static credential.

For OAuth, `BETTER_AUTH_URL` must be your public HTTPS origin. The OAuth issuer
is `${BETTER_AUTH_URL}/api/auth`, and `${BETTER_AUTH_URL}/mcp` is the RFC 9728
resource and the access-token audience; if it disagrees with the origin the
client actually reached, discovery and token verification fail rather than
degrading quietly.

The nginx config already exposes the discovery documents at the origin root,
where clients probe for them:

```
/.well-known/oauth-authorization-server
/.well-known/oauth-authorization-server/api/auth
/.well-known/openid-configuration
/.well-known/oauth-protected-resource
/.well-known/oauth-protected-resource/mcp
```

Verify a deployment with:

```bash
curl -s https://your-domain/.well-known/oauth-authorization-server | jq .issuer
```

The `issuer` must equal your public origin followed by `/api/auth`. If it comes
back as something else, `BETTER_AUTH_URL` is wrong or not reaching the app
container.

Per-client setup instructions (claude.ai, Claude Desktop, Claude Code, generic
clients) live in the app itself, under *Profile → MCP*, with your own URL already
filled in. For how the tokens work, see
[security-authentication.md](./security-authentication.md#oauth-21-access-tokens-mcp)
and [ADR 0001](./decisions/0001-better-auth-as-oauth-server-for-mcp.md).

## CalDAV/CardDAV

Sync is served at `https://your-domain/carddav/` and `/caldav/`, with
`/.well-known/carddav` and `/.well-known/caldav` redirecting there for clients
that autodiscover. Clients authenticate with an app password, not the account
password — see [security-authentication.md](./security-authentication.md#app-passwords-caldavcarddav).

### What a sync can and cannot change

A vCard is narrower than the app's data model, so an edit arriving over CardDAV
is applied as "change what this card can express", never as "replace
everything". Four cases are worth knowing before you field a support question:

- **Employment history.** A vCard has one `ORG`/`TITLE` slot. A sync updates the
  current position's job title, organization, department and notes, and leaves
  its start date and every past position alone. A card with no `ORG`/`TITLE` at
  all leaves the history untouched rather than clearing it.
- **Photos.** Only an `http(s)` `PHOTO` URL is stored. Apple clients send the
  image inline (`data:` or vCard 3 `ENCODING=b`), which is not a URL — that is
  ignored and the photo already on the friend is kept. A consequence: a photo
  cannot be removed over CardDAV, only in the app.
- **Archived friends.** An archived friend leaves the address book. A client
  that still holds the card and tries to save an edit gets a `403` once, then
  drops the card on its next sync.
- **Collectives.** Every collective appears in the address book as a read-only
  group card (`KIND:group`; vCard 3 clients see `X-ADDRESSBOOKSERVER-KIND:GROUP`).
  Its `MEMBER` entries list only active members whose own card is in the address
  book, so archived and deleted friends drop out. Creating, editing or deleting
  a group card from a client returns `403`; collectives are managed in the app.

## Address autocomplete

PostGIS-backed address lookup needs a one-off OpenStreetMap import (the
`osm-import` profile) before `POSTGIS_ADDRESS_ENABLED` does anything. The full
procedure, including data volume sizing, is in
[postgis-address-autocomplete.md](./postgis-address-autocomplete.md).

## Backups

Two volumes hold state you cannot regenerate:

| Volume | Contents |
|--------|----------|
| `postgres_data` | Everything — friends, encounters, accounts, passkeys, OAuth grants |
| `freundebuch_uploads` | Uploaded photos (mounted at `/app/uploads` in the app) |

`osm_data` only caches downloaded PBF files and is safe to lose.

Back up the database with `pg_dump` against the `postgres` container rather than
copying the volume while it is running:

```bash
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_dump -Fc -U "${POSTGRES_USER:-freundebuch}" "${POSTGRES_DB:-freundebuch}" \
  > "freundebuch-$(date +%F).dump"
```

Restore into an empty (or to-be-overwritten) database:

```bash
docker compose -f docker-compose.prod.yml exec -T postgres \
  pg_restore -U "${POSTGRES_USER:-freundebuch}" -d "${POSTGRES_DB:-freundebuch}" \
  --clean --if-exists < freundebuch-2026-01-01.dump
```

**Dump before every upgrade.** Migrations run automatically now and some are
destructive by design — `1779668100000_unify-user-identity` drops columns, and
its `down()` cannot restore password hashes. A dump is the only way back.

### Upgrading from a `/var/lib/postgresql/data` mount

Up to and including the previous release, both compose files mounted
`postgres_data` at `/var/lib/postgresql/data`. PostgreSQL 18 images keep
`PGDATA` at `/var/lib/postgresql/18/docker`, so that mount persisted nothing:
the cluster lives in the anonymous volume Docker creates for the image's
declared `VOLUME /var/lib/postgresql`, which `docker compose up` re-attaches but
`docker compose down -v` (or removing the container) destroys.

The compose files now mount `postgres_data:/var/lib/postgresql`. **Copy the
cluster over before you start the new stack, or Postgres initialises an empty
database and your data stays behind in the anonymous volume:**

```bash
# 1. find the anonymous volume that currently holds the cluster
old=$(docker inspect freundebuch-postgres --format '{{range .Mounts}}{{if eq .Destination "/var/lib/postgresql"}}{{.Name}}{{end}}{{end}}')
# 2. stop postgres, copy the cluster into the named volume
docker compose -f docker-compose.prod.yml stop postgres
docker run --rm -v "$old":/from -v "$(basename "$PWD")_postgres_data":/to alpine sh -c 'cp -a /from/. /to/'
# 3. pull the new compose file and start; verify with \l before removing $old
docker compose -f docker-compose.prod.yml up -d postgres
```

Verify with `docker compose -f docker-compose.prod.yml exec postgres psql -U
"${POSTGRES_USER:-freundebuch}" -l` that your database is listed, and only then
`docker volume rm "$old"`.

## Health checks

Both services define a Docker healthcheck, so `docker compose ps` shows real
status. Manually:

| Endpoint | Serves |
|----------|--------|
| `https://your-domain/health` | Backend liveness through nginx |
| `http://localhost:3000/health` (inside the app) | Backend liveness — process is up. No database access, so a database blip never restarts a healthy container. The body also names the `release`. The container healthcheck watches this check through nginx. |
| `http://localhost:3000/health/ready` (inside the app) | Backend readiness — both connection pools plus the uploads volume: 200 `{"status":"ready","checks":{"db":true,"authDb":true,"uploads":true},"signupEnabled":true,"demoMode":false,"emailEnabled":true}` or 503 with the failing check `false`. Point your monitoring here; the container healthcheck does not watch it, because Traefik drops an unhealthy container from its routes. |
| `http://localhost:3100/health` (inside the app) | MCP server |

Only requests from inside the container to port 3000 (loopback, no
`X-Forwarded-For`) see the release, `checks` and `emailEnabled`. Every request
through nginx gets `{"status":"ok"}` and
`{"status":…,"signupEnabled":…,"demoMode":…}` only, plus `sentryDsn` when
`SENTRY_TUNNEL_DSN` is set. The public endpoints therefore do not reveal the
exact version, the mail setup or the state of the dependencies. To see the
details, run the request in the container:

```sh
docker exec freundebuch curl -s http://localhost:3000/health/ready
```

`emailEnabled` mirrors whether `SMTP_HOST` is set. `signupEnabled` is true while
no account exists or when `ALLOW_SIGNUP=true`.

The readiness body is cached for five seconds. It is a public endpoint that the
frontend fetches on every page load, and each check takes a client out of both
connection pools, so without the cache a burst of anonymous requests would
compete with sign-in. When you are fixing a failing check, allow up to five
seconds before `curl` reflects it.

## Troubleshooting

| Symptom | Likely cause |
|---------|--------------|
| The backend or the MCP server restarts at boot with a config validation error | `BETTER_AUTH_SECRET` is under 32 characters or still contains a placeholder phrase |
| Logs are pretty-printed and colourful in production | `ENV` is not `production` |
| Passkey registration fails | `WEBAUTHN_RP_ID` does not match the browser's origin — it must be the bare domain, no scheme and no port. Compose refuses to start when it is unset, so it cannot simply be absent |
| claude.ai cannot connect, but Claude Desktop with an app password can | OAuth discovery — check the `issuer` with the `curl` above |
| MCP bearer tokens are always rejected | `BETTER_AUTH_URL` differs from the origin that the client reaches (issuer and audience no longer match) |
| Token requests fail and the backend logs "Failed to decrypt private key" | `BETTER_AUTH_SECRET` changed. Run `DELETE FROM auth.jwks;` (see [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret)) |
| One AI assistant gets 401 on `/mcp` while others work | The client sends no `resource` parameter, so it received an opaque access token; the MCP server accepts only JWT access tokens |
| Rate limiting throttles everyone at once | `TRUST_PROXY` is unset, so every request looks like it comes from the proxy — or `TRUSTED_PROXY_HOPS` does not match your chain, so the key is an inner proxy's address rather than the client's. With the bundled nginx resolving the client (`NGINX_REAL_IP_FROM`), `1` is correct even behind Traefik |
| Notification channels show `****` and digests stop arriving | `BETTER_AUTH_SECRET` changed, so the stored channel credentials no longer decrypt — users must re-enter them, see [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret) |
| Password-reset mails never arrive | `SMTP_HOST` is unset (nothing is sent at all), or the relay rejects the default `no-reply@<domain>` sender — set `SMTP_FROM`. Delivery failures are logged at `error` with `kind: "password-reset"` |
| The app opens, but every request fails while the container is healthy | `/health/ready` is failing: `docker exec freundebuch curl -s http://localhost:3000/health/ready` and look at which `checks` entry is `false` (uploads volume read-only is the usual one) |
