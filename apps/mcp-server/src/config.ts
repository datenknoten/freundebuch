import path from 'node:path';
import { ConfigurationError } from '@datenknoten/kit';
import { LOG_LEVELS } from '@datenknoten/kit/logger';
import { parseEnv } from '@datenknoten/kit/schema';
import { SecretType } from '@freundebuch/backend/utils/secret-type.js';
import { type } from 'arktype';

const BooleanString = type('"true" | "false" | "TRUE" | "FALSE" | "1" | "0"').pipe(
  (value) => value === 'true' || value === 'TRUE' || value === '1',
);

export const ConfigSchema = type({
  DATABASE_URL: 'string > 0',
  DATABASE_POOL_MIN: 'string.integer.parse = "1"',
  DATABASE_POOL_MAX: 'string.integer.parse = "5"',
  DATABASE_CONNECTION_TIMEOUT_MS: 'string.integer.parse = "5000"',
  DATABASE_IDLE_TIMEOUT_MS: 'string.integer.parse = "30000"',
  DATABASE_STATEMENT_TIMEOUT_MS: 'string.integer.parse = "30000"',
  MCP_PORT: 'string.integer.parse = "3100"',
  // The release of the running image; the Dockerfile sets it from the build argument.
  VERSION: 'string = "0.0.0-dev"',
  LOG_LEVEL: type.enumerated(...LOG_LEVELS).default('info'),
  // No default: deploying to production without explicitly setting ENV would
  // silently use development defaults (e.g. pino-pretty transport). Fail closed.
  ENV: '"development" | "production" | "test"',
  // Shared with the backend's Better Auth instance. The MCP server co-locates a
  // Better Auth instance (imported from @freundebuch/backend) to read the
  // signing keys of OAuth access tokens; it must use the same secret and
  // database as the authorization server, because the private keys are
  // encrypted with the secret. Declared here so a missing secret fails fast at
  // boot rather than on the first OAuth request.
  // Same rules as the backend: a copied placeholder is rejected.
  BETTER_AUTH_SECRET: SecretType,
  // Public origin of this deployment (e.g. https://freundebuch.example.com),
  // used to build the RFC 9728 `resource_metadata` URL in the 401 Bearer
  // challenge. Required when ENV=production (see loadConfig); in development
  // it is derived per-request from the X-Forwarded-Proto / Host headers.
  'BETTER_AUTH_URL?': 'string > 0',
  // The remaining keys configure the co-located Better Auth instance exactly as
  // the backend configures its own (see AuthConfig in the backend's lib/auth.ts).
  FRONTEND_URL: 'string = "http://localhost:5173"',
  'WEBAUTHN_RP_ID?': 'string',
  RATE_LIMIT_ENABLED: BooleanString.default('true'),
  'SMTP_HOST?': 'string',
  'SMTP_PORT?': 'string.integer.parse',
  'SMTP_USER?': 'string',
  'SMTP_PASSWORD?': 'string',
  'SMTP_FROM?': 'string',
  SMTP_SECURE: BooleanString.default('false'),
  // The backend's FriendsService needs a PhotoService; same defaults as the backend.
  BACKEND_URL: 'string = "http://localhost:3000"',
  UPLOAD_DIR: type('string').default(() => path.join(process.cwd(), 'uploads', 'friends')),
  // Geocoding for addresses written by the MCP tools; same keys and defaults as the backend.
  OVERPASS_API_URL: 'string = "https://overpass-api.de/api/interpreter"',
  OVERPASS_FALLBACK_URL: 'string = "https://overpass.kumi.systems/api/interpreter"',
  'NOMINATIM_CONTACT_EMAIL?': 'string',
  POSTGIS_ADDRESS_ENABLED: BooleanString.default('false'),
  POSTGIS_ADDRESS_DACH_ONLY: BooleanString.default('true'),
  '+': 'delete',
});

export type Config = typeof ConfigSchema.infer;

export function loadConfig(
  // biome-ignore lint/style/noProcessEnv: the config module is the one reader of the environment
  env: Record<string, string | undefined> = process.env,
) {
  const config: Config = parseEnv(ConfigSchema, env);
  // Without it the challenge URL comes from the client-supplied Host header,
  // so a forged Host could point OAuth clients at another authorization
  // server.
  if (config.ENV === 'production' && config.BETTER_AUTH_URL === undefined) {
    throw new ConfigurationError('BETTER_AUTH_URL is required when ENV=production');
  }
  return config;
}
