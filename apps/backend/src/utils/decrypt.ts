import { createDecipheriv } from 'node:crypto';
import { CredentialDecryptError } from '../errors/credential-decrypt.error.js';
import {
  ALGORITHM,
  ENVELOPE_PREFIX_V1,
  ENVELOPE_PREFIX_V2,
  ENVELOPE_PREFIX_V3,
} from './credential-envelope.js';
import type { CredentialKeyring } from './credential-keyring.js';

interface ParsedEnvelope {
  key: Buffer;
  /** `<iv>:<tag>:<ciphertext>` */
  body: string;
  /** v1 was written without associated data. */
  hasContext: boolean;
}

/** Picks the key and the payload of an envelope; undefined for plaintext. */
function parseEnvelope(value: string, keyring: CredentialKeyring) {
  let parsed: ParsedEnvelope | undefined;
  if (value.startsWith(ENVELOPE_PREFIX_V3) === true) {
    const rest = value.slice(ENVELOPE_PREFIX_V3.length);
    const separator = rest.indexOf(':');
    if (separator === -1) {
      throw new CredentialDecryptError('Malformed encrypted credential envelope');
    }
    const keyId = rest.slice(0, separator);
    const match = [keyring.primary, keyring.previous].find((entry) => entry?.id === keyId);
    if (match === undefined) {
      throw new CredentialDecryptError(
        'Stored credential uses an unknown key id; set CREDENTIALS_ENCRYPTION_KEY_PREVIOUS',
      );
    }
    parsed = { key: match.key, body: rest.slice(separator + 1), hasContext: true };
  } else if (value.startsWith(ENVELOPE_PREFIX_V2) === true) {
    parsed = {
      key: keyring.legacy,
      body: value.slice(ENVELOPE_PREFIX_V2.length),
      hasContext: true,
    };
  } else if (value.startsWith(ENVELOPE_PREFIX_V1) === true) {
    parsed = {
      key: keyring.legacy,
      body: value.slice(ENVELOPE_PREFIX_V1.length),
      hasContext: false,
    };
  }
  return parsed;
}

/**
 * Decrypt an envelope. Values without the envelope are returned unchanged:
 * rows written before encryption existed are plaintext and stay readable
 * until the startup backfill (or the next write) converts them.
 *
 * Throws when the envelope is present but cannot be authenticated — a wrong
 * key, an unknown key id, a tampered value, or a ciphertext presented under
 * the wrong context must not silently degrade to garbage.
 */
export function decrypt(value: string, context: string, keyring: CredentialKeyring) {
  const envelope = parseEnvelope(value, keyring);
  if (envelope === undefined) {
    return value;
  }

  const parts = envelope.body.split(':');
  const [iv, authTag, ciphertext] = parts;
  if (parts.length !== 3 || iv === undefined || authTag === undefined || ciphertext === undefined) {
    throw new CredentialDecryptError('Malformed encrypted credential envelope');
  }

  try {
    const decipher = createDecipheriv(ALGORITHM, envelope.key, Buffer.from(iv, 'base64url'));
    // Setting associated data on a v1 value would fail the tag check.
    if (envelope.hasContext === true) {
      decipher.setAAD(Buffer.from(context, 'utf8'));
    }
    decipher.setAuthTag(Buffer.from(authTag, 'base64url'));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]);
    return plain.toString('utf8');
  } catch {
    throw new CredentialDecryptError(
      'Stored credential could not be decrypted; re-enter the channel credentials',
    );
  }
}
