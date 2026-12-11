import type { CredentialKeyring } from './credential-keyring.js';
import { credentialWritePrefix } from './credential-write-prefix.js';
import { decrypt } from './decrypt.js';
import { encrypt } from './encrypt.js';

/**
 * Encrypt a nullable credential for a write path. A value that already carries
 * the current write envelope is passed through so a re-save never
 * double-wraps; any older envelope is re-wrapped under the current key.
 */
export function encryptOptional(
  value: string | null | undefined,
  context: string,
  keyring: CredentialKeyring,
) {
  if (value === null || value === undefined) {
    return null;
  }
  if (value.startsWith(credentialWritePrefix(keyring)) === true) {
    return value;
  }
  return encrypt(decrypt(value, context, keyring), context, keyring);
}
