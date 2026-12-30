import type { EnvDoc } from '@freundebuch/backend/utils/render-env-table.js';
import type { Config } from './config.js';

export const ENV_DOCS = {
  DATABASE_URL: {
    requiredIn: 'production',
    note: 'The same database as the backend',
    internal: false,
  },
  ENV: {
    requiredIn: 'production',
    note: '`production`. No default: the MCP server refuses to boot without it, deliberately',
    internal: false,
  },
  BETTER_AUTH_SECRET: {
    requiredIn: 'production',
    note: "The same value as the backend's. It co-locates a Better Auth instance that reads the OAuth signing keys and can create the first one",
    internal: false,
  },
  BETTER_AUTH_URL: {
    requiredIn: 'production',
    note: "The same value as the backend's. The MCP server refuses to boot in production without it: otherwise it would build the OAuth challenge URL from the client-supplied `Host` header. `docker-compose.prod.yml` sets it from `PUBLIC_HOST`",
    internal: false,
  },
  MCP_PORT: {
    requiredIn: 'never',
    note: 'HTTP port of the MCP server; the image sets it, and nginx expects it',
    internal: false,
  },
  LOG_LEVEL: {
    requiredIn: 'never',
    note: 'Log verbosity',
    internal: false,
  },
  DATABASE_POOL_MIN: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  DATABASE_POOL_MAX: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  DATABASE_CONNECTION_TIMEOUT_MS: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  DATABASE_IDLE_TIMEOUT_MS: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  DATABASE_STATEMENT_TIMEOUT_MS: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  FRONTEND_URL: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  BACKEND_URL: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  WEBAUTHN_RP_ID: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_HOST: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_PORT: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_USER: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_PASSWORD: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_FROM: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  SMTP_SECURE: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  OVERPASS_API_URL: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  OVERPASS_FALLBACK_URL: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  NOMINATIM_CONTACT_EMAIL: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  POSTGIS_ADDRESS_ENABLED: {
    requiredIn: 'never',
    note: "The same value as the backend's",
    internal: false,
  },
  POSTGIS_ADDRESS_DACH_ONLY: {
    requiredIn: 'never',
    note: "The same value as the backend's",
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
