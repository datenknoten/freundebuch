import { ENVELOPE_PREFIX_V2, ENVELOPE_PREFIX_V3 } from './credential-envelope.js';
import type { CredentialKeyring } from './credential-keyring.js';

/** The prefix every new envelope gets; values without it are due for a re-wrap. */
export function credentialWritePrefix(keyring: CredentialKeyring) {
  return keyring.primary === undefined
    ? ENVELOPE_PREFIX_V2
    : `${ENVELOPE_PREFIX_V3}${keyring.primary.id}:`;
}
