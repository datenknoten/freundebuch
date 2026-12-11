import { createHash, hkdfSync } from 'node:crypto';
import { ConfigurationError } from '@datenknoten/kit';
import type { Config } from '../config.js';

const KEY_BYTES = 32;
const HKDF_SALT = 'freundebuch';
const HKDF_INFO_LEGACY = 'notification-credentials';
const HKDF_INFO_V3 = 'notification-credentials-v3';

export interface CredentialKey {
  /** Written into every v3 envelope, so a reader picks the right key. */
  id: string;
  key: Buffer;
}

export interface CredentialKeyring {
  /** HKDF(BETTER_AUTH_SECRET): reads enc:v1/enc:v2; writes when no primary exists. */
  legacy: Buffer;
  /** From CREDENTIALS_ENCRYPTION_KEY; all writes use it when present. */
  primary: CredentialKey | undefined;
  /** From CREDENTIALS_ENCRYPTION_KEY_PREVIOUS; read-only, for rotation. */
  previous: CredentialKey | undefined;
}

/** The key id is a short hash of the derived key: stable, and not the key itself. */
function deriveV3Key(secret: string) {
  const key = Buffer.from(hkdfSync('sha256', secret, HKDF_SALT, HKDF_INFO_V3, KEY_BYTES));
  const credentialKey: CredentialKey = {
    id: createHash('sha256').update(key).digest('hex').slice(0, 8),
    key,
  };
  return credentialKey;
}

/** Derive every credential key once at boot and pass the keyring on. */
export function createCredentialKeyring(
  config: Pick<
    Config,
    'BETTER_AUTH_SECRET' | 'CREDENTIALS_ENCRYPTION_KEY' | 'CREDENTIALS_ENCRYPTION_KEY_PREVIOUS'
  >,
) {
  // Without a primary every write uses the legacy key, so the boot backfill
  // would re-wrap all v3 values under BETTER_AUTH_SECRET.
  if (
    config.CREDENTIALS_ENCRYPTION_KEY === undefined &&
    config.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS !== undefined
  ) {
    throw new ConfigurationError(
      'CREDENTIALS_ENCRYPTION_KEY_PREVIOUS requires CREDENTIALS_ENCRYPTION_KEY',
    );
  }
  // The same value would keep both keys tied to one secret, so rotating
  // BETTER_AUTH_SECRET would no longer leave the credentials readable.
  if (config.CREDENTIALS_ENCRYPTION_KEY === config.BETTER_AUTH_SECRET) {
    throw new ConfigurationError('CREDENTIALS_ENCRYPTION_KEY must differ from BETTER_AUTH_SECRET');
  }
  const keyring: CredentialKeyring = {
    legacy: Buffer.from(
      hkdfSync('sha256', config.BETTER_AUTH_SECRET, HKDF_SALT, HKDF_INFO_LEGACY, KEY_BYTES),
    ),
    primary:
      config.CREDENTIALS_ENCRYPTION_KEY === undefined
        ? undefined
        : deriveV3Key(config.CREDENTIALS_ENCRYPTION_KEY),
    previous:
      config.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS === undefined
        ? undefined
        : deriveV3Key(config.CREDENTIALS_ENCRYPTION_KEY_PREVIOUS),
  };
  return keyring;
}
