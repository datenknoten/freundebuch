import { createCipheriv, randomBytes } from 'node:crypto';
import { ALGORITHM, IV_BYTES } from './credential-envelope.js';
import type { CredentialKeyring } from './credential-keyring.js';
import { credentialWritePrefix } from './credential-write-prefix.js';

/** Encrypts with the primary key (v3) when one is configured, else the legacy key (v2). */
export function encrypt(plain: string, context: string, keyring: CredentialKeyring) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keyring.primary?.key ?? keyring.legacy, iv);
  cipher.setAAD(Buffer.from(context, 'utf8'));
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const parts = [
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    ciphertext.toString('base64url'),
  ];
  return `${credentialWritePrefix(keyring)}${parts.join(':')}`;
}
