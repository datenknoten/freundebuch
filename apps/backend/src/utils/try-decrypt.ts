import type { CredentialKeyring } from './credential-keyring.js';
import { decrypt } from './decrypt.js';

/**
 * Decrypt without throwing, for read paths that only need a display hint and
 * must keep working after a secret rotation (so the user can re-enter the
 * credential through the UI).
 */
export function tryDecrypt(value: string, context: string, keyring: CredentialKeyring) {
  try {
    return decrypt(value, context, keyring);
  } catch {
    return null;
  }
}
