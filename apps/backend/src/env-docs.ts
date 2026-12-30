import type { Config } from './config.js';
import type { EnvDoc } from './utils/render-env-table.js';

export const ENV_DOCS = {
  DATABASE_URL: {
    requiredIn: 'production',
    note: "Set by compose from `POSTGRES_*`. For an external database, set it to that database's URL; it then also reaches every process of the app and `osm-import`. Compose still requires `POSTGRES_PASSWORD` (any value) and still starts the bundled `postgres` container, which then stays unused. Must start with `postgres://` or `postgresql://`; validated at boot",
    internal: false,
  },
  BETTER_AUTH_SECRET: {
    requiredIn: 'production',
    note: '**At least 32 characters**, and it must not contain `change-this`, `your-secret`, or `REPLACE`: the config schema rejects placeholder secrets. `openssl rand -base64 48` is fine. Not rotatable without user-visible loss, see [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret)',
    internal: false,
  },
  ENV: {
    requiredIn: 'production',
    note: "`production`. This is the one the backend's config reads; unset, you get development behaviour (pretty-printed logs, `development` as the Sentry environment, password-reset URLs in the debug log)",
    internal: false,
  },
  FRONTEND_URL: {
    requiredIn: 'production',
    note: 'Your public HTTPS origin. Also the Better Auth trusted origin. Set by compose from `PUBLIC_HOST`',
    internal: false,
  },
  BACKEND_URL: {
    requiredIn: 'production',
    note: 'Same origin: everything is served from one host behind nginx. Set by compose from `PUBLIC_HOST`',
    internal: false,
  },
  BETTER_AUTH_URL: {
    requiredIn: 'never',
    note: 'Needed for MCP OAuth: your public HTTPS origin; compose defaults it to `https://$PUBLIC_HOST`. Leave it unset or keep it equal to that. See [Connecting AI assistants](#connecting-ai-assistants-mcp)',
    internal: false,
  },
  WEBAUTHN_RP_ID: {
    requiredIn: 'production',
    note: 'Bare domain, e.g. `freundebuch.example.com` (no scheme, no port). Only passkeys read it, but `docker-compose.prod.yml` requires it because the fallback (`localhost`) fails unnoticed until a user tries to register one',
    internal: false,
  },
  TRUST_PROXY: {
    requiredIn: 'never',
    note: '`true` behind a proxy, so rate limiting uses the real client IP from `X-Forwarded-For`',
    internal: false,
  },
  TRUSTED_PROXY_HOPS: {
    requiredIn: 'never',
    note: 'How many proxies front the app; the client is that many entries from the right of `X-Forwarded-For`. `1` is right whenever nginx resolves the client itself (see [nginx](#nginx)). Only raise it when realip is off, e.g. `2` for Traefik → nginx',
    internal: false,
  },
  DATABASE_POOL_MIN: {
    requiredIn: 'never',
    note: 'Minimum size of the database pool; see [Connection budget](#connection-budget)',
    internal: false,
  },
  DATABASE_POOL_MAX: {
    requiredIn: 'never',
    note: 'Maximum size of the database pool; see [Connection budget](#connection-budget)',
    internal: false,
  },
  DATABASE_CONNECTION_TIMEOUT_MS: {
    requiredIn: 'never',
    note: 'How long to wait for a new database connection',
    internal: false,
  },
  DATABASE_IDLE_TIMEOUT_MS: {
    requiredIn: 'never',
    note: 'When an idle pooled connection is closed',
    internal: false,
  },
  DATABASE_STATEMENT_TIMEOUT_MS: {
    requiredIn: 'never',
    note: 'Longest run time of one SQL statement',
    internal: false,
  },
  PORT: {
    requiredIn: 'never',
    note: 'HTTP port of the backend; the image sets it, and nginx expects it',
    internal: false,
  },
  NOMINATIM_CONTACT_EMAIL: {
    requiredIn: 'never',
    note: "Recommended: OSM's usage policy wants a contact address; without one, geocoding may get rate-limited",
    internal: false,
  },
  OVERPASS_API_URL: {
    requiredIn: 'never',
    note: 'Overpass endpoint for the address lookup',
    internal: false,
  },
  OVERPASS_FALLBACK_URL: {
    requiredIn: 'never',
    note: 'Overpass endpoint used when the first one fails',
    internal: false,
  },
  LOG_LEVEL: {
    requiredIn: 'never',
    note: 'Log verbosity',
    internal: false,
  },
  SENTRY_DSN: {
    requiredIn: 'never',
    note: 'Backend error tracking, off when unset. `docker-compose.prod.yml` does not pass it on. The privacy page follows only `SENTRY_TUNNEL_DSN`, so tell your users if you set this one',
    internal: false,
  },
  SENTRY_TUNNEL_DSN: {
    requiredIn: 'never',
    note: "Browser error reporting: the frontend's public Sentry DSN. When set, the browser starts Sentry (errors, traces, 10 % session replay) through `/api/sentry-tunnel`, and the privacy page lists Sentry. Unset: no browser Sentry",
    internal: false,
  },
  CREDENTIALS_ENCRYPTION_KEY: {
    requiredIn: 'never',
    note: 'Recommended: dedicated key (≥ 32 characters, e.g. `openssl rand -hex 32`) for the notification credentials at rest. Unset, they are keyed by `BETTER_AUTH_SECRET`. See [Rotating `BETTER_AUTH_SECRET`](#rotating-better_auth_secret)',
    internal: false,
  },
  CREDENTIALS_ENCRYPTION_KEY_PREVIOUS: {
    requiredIn: 'never',
    note: 'The old `CREDENTIALS_ENCRYPTION_KEY`, read-only during a key rotation, until the boot backfill has re-encrypted everything',
    internal: false,
  },
  POSTGIS_ADDRESS_ENABLED: {
    requiredIn: 'never',
    note: 'Turn on only after running the OSM import, see [postgis-address-autocomplete.md](./postgis-address-autocomplete.md)',
    internal: false,
  },
  POSTGIS_ADDRESS_DACH_ONLY: {
    requiredIn: 'never',
    note: 'Limit the local address data to Germany, Austria and Switzerland',
    internal: false,
  },
  SMTP_HOST: {
    requiredIn: 'never',
    note: 'Needed for password reset: hostname of your SMTP relay. **Without it no mail is ever sent**: "forgot password" still answers 200, but the reset link only reaches the log, and only outside production',
    internal: false,
  },
  SMTP_PORT: {
    requiredIn: 'never',
    note: 'Defaults to `587` (`465` when `SMTP_SECURE=true`)',
    internal: false,
  },
  SMTP_USER: {
    requiredIn: 'never',
    note: 'For authenticated relays; omit it for an unauthenticated relay on your own network',
    internal: false,
  },
  SMTP_PASSWORD: {
    requiredIn: 'never',
    note: 'Password for `SMTP_USER`',
    internal: false,
  },
  SMTP_FROM: {
    requiredIn: 'never',
    note: 'Envelope sender, e.g. `Freundebuch <no-reply@example.com>`. Defaults to `no-reply@<FRONTEND_URL host>`, which many relays reject, so set it',
    internal: false,
  },
  SMTP_SECURE: {
    requiredIn: 'never',
    note: '`true` for implicit TLS (port 465). `false` connects in the clear and upgrades via STARTTLS, which is what 587 expects. The upgrade is mandatory unless `SMTP_HOST` is `localhost`, `127.0.0.1` or `::1`: a relay that cannot do STARTTLS makes the send fail',
    internal: false,
  },
  ALLOW_SIGNUP: {
    requiredIn: 'never',
    note: 'The first account can always register, then registration closes: `POST /api/auth/sign-up/email` returns 403 `SIGNUP_DISABLED` and the frontend hides the register link. `true` keeps registration open. Existing accounts are unaffected',
    internal: false,
  },
  DEMO_MODE: {
    requiredIn: 'never',
    note: 'For a public demo with one shared account. `true` shows a banner and refuses with 403 `DEMO_MODE`: registration, changes to the password, email and account, account deletion, the session list, session revocation, password reset and verification mails, passkey registration, change and removal, creating, changing and testing notification channels, and photo uploads. The banner says that the data resets regularly; install a reset job such as `scripts/demo-reset.sh` yourself',
    internal: false,
  },
  VERSION: {
    requiredIn: 'never',
    note: 'Release of the image, set from the build argument',
    internal: true,
  },
  RATE_LIMIT_ENABLED: {
    requiredIn: 'never',
    note: 'Off only in test suites',
    internal: true,
  },
  UPLOAD_DIR: {
    requiredIn: 'never',
    note: 'Upload directory, set by the image',
    internal: true,
  },
} satisfies Record<keyof Config, EnvDoc>;
