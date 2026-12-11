import { createCipheriv, hkdfSync } from 'node:crypto';
import { ConfigurationError } from '@datenknoten/kit';
import { describe, expect, it } from 'vitest';
import { CredentialDecryptError } from '../../src/errors/credential-decrypt.error.js';
import { credentialContext } from '../../src/utils/credential-context.js';
import { createCredentialKeyring } from '../../src/utils/credential-keyring.js';
import { decrypt } from '../../src/utils/decrypt.js';
import { encrypt } from '../../src/utils/encrypt.js';
import { encryptOptional } from '../../src/utils/encrypt-optional.js';
import { tryDecrypt } from '../../src/utils/try-decrypt.js';
import { TEST_AUTH_SECRET } from '../helpers/test-env.js';

const KEY_A = 'credential-key-a-0123456789abcdef0123456789abcdef';
const KEY_B = 'credential-key-b-0123456789abcdef0123456789abcdef';

/** Only BETTER_AUTH_SECRET: writes enc:v2. */
const LEGACY = createCredentialKeyring({ BETTER_AUTH_SECRET: TEST_AUTH_SECRET });
const WITH_A = createCredentialKeyring({
  BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
  CREDENTIALS_ENCRYPTION_KEY: KEY_A,
});
const ROTATED_TO_B = createCredentialKeyring({
  BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
  CREDENTIALS_ENCRYPTION_KEY: KEY_B,
  CREDENTIALS_ENCRYPTION_KEY_PREVIOUS: KEY_A,
});
const ONLY_B = createCredentialKeyring({
  BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
  CREDENTIALS_ENCRYPTION_KEY: KEY_B,
});

const TOKEN = '1234567890:AAExampleTelegramBotTokenValue';
const CONTEXT = credentialContext('11111111-1111-4111-8111-111111111111', 'telegram_bot_token');

/** A v1 envelope: same key and cipher, no associated data. */
function legacyV1Envelope(plain: string) {
  const key = Buffer.from(
    hkdfSync('sha256', TEST_AUTH_SECRET, 'freundebuch', 'notification-credentials', 32),
  );
  const iv = Buffer.alloc(12, 7);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `enc:v1:${[
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    ciphertext.toString('base64url'),
  ].join(':')}`;
}

describe('credential encryption', () => {
  it('round-trips a credential', () => {
    const envelope = encrypt(TOKEN, CONTEXT, LEGACY);
    expect(decrypt(envelope, CONTEXT, LEGACY)).toBe(TOKEN);
  });

  it('does not leak the plaintext and uses a fresh IV per call', () => {
    const first = encrypt(TOKEN, CONTEXT, LEGACY);
    const second = encrypt(TOKEN, CONTEXT, LEGACY);

    expect(first).not.toContain(TOKEN);
    expect(first).not.toBe(second);
    expect(first.startsWith('enc:')).toBe(true);
    expect(decrypt(second, CONTEXT, LEGACY)).toBe(TOKEN);
  });

  it('rejects a tampered ciphertext', () => {
    const [prefix, version, iv, tag, ciphertext = ''] = encrypt(TOKEN, CONTEXT, LEGACY).split(':');
    const flipped =
      ciphertext.startsWith('A') === true ? `B${ciphertext.slice(1)}` : `A${ciphertext.slice(1)}`;
    const tampered = [prefix, version, iv, tag, flipped].join(':');

    expect(() => decrypt(tampered, CONTEXT, LEGACY)).toThrow('could not be decrypted');
    expect(tryDecrypt(tampered, CONTEXT, LEGACY)).toBeNull();
  });

  it('rejects a truncated envelope', () => {
    expect(() => decrypt('enc:v1:only-one-part', CONTEXT, LEGACY)).toThrow(
      'Malformed encrypted credential',
    );
  });

  it('passes legacy plaintext through unchanged', () => {
    expect(TOKEN.startsWith('enc:')).toBe(false);
    expect(decrypt(TOKEN, CONTEXT, LEGACY)).toBe(TOKEN);
  });

  it('encrypts nullable input without double-wrapping', () => {
    expect(encryptOptional(null, CONTEXT, LEGACY)).toBeNull();
    expect(encryptOptional(undefined, CONTEXT, LEGACY)).toBeNull();

    const once = encrypt(TOKEN, CONTEXT, LEGACY);
    expect(encryptOptional(once, CONTEXT, LEGACY)).toBe(once);

    const wrapped = encryptOptional(TOKEN, CONTEXT, LEGACY);
    expect(wrapped).not.toBeNull();
    expect(decrypt(wrapped as string, CONTEXT, LEGACY)).toBe(TOKEN);
  });

  it('cannot decrypt with a different secret', () => {
    const envelope = encrypt(TOKEN, CONTEXT, LEGACY);
    const rotated = createCredentialKeyring({
      BETTER_AUTH_SECRET: 'rotated-better-auth-secret-rotated-secret-value-2',
    });

    expect(() => decrypt(envelope, CONTEXT, rotated)).toThrow('could not be decrypted');
  });

  it('cannot decrypt a credential under another user or column', () => {
    const envelope = encrypt(TOKEN, CONTEXT, WITH_A);
    const otherUser = credentialContext(
      '22222222-2222-4222-8222-222222222222',
      'telegram_bot_token',
    );
    const otherColumn = credentialContext(
      '11111111-1111-4111-8111-111111111111',
      'matrix_access_token',
    );

    expect(() => decrypt(envelope, otherUser, WITH_A)).toThrow('could not be decrypted');
    expect(() => decrypt(envelope, otherColumn, WITH_A)).toThrow('could not be decrypted');
  });

  it('reads a v1 envelope and upgrades it to v2 on the next write', () => {
    const legacy = legacyV1Envelope(TOKEN);

    // v1 carries no associated data, so any context reads it.
    expect(decrypt(legacy, CONTEXT, LEGACY)).toBe(TOKEN);
    expect(decrypt(legacy, CONTEXT, WITH_A)).toBe(TOKEN);

    const upgraded = encryptOptional(legacy, CONTEXT, LEGACY);
    expect(upgraded).not.toBeNull();
    expect(upgraded as string).toMatch(/^enc:v2:/);
    expect(decrypt(upgraded as string, CONTEXT, LEGACY)).toBe(TOKEN);
  });
});

describe('credential keyring', () => {
  it('writes v3 envelopes with the key id of the primary key', () => {
    const envelope = encrypt(TOKEN, CONTEXT, WITH_A);

    expect(envelope.startsWith(`enc:v3:${WITH_A.primary?.id}:`)).toBe(true);
    expect(WITH_A.primary?.id).toMatch(/^[0-9a-f]{8}$/);
    expect(decrypt(envelope, CONTEXT, WITH_A)).toBe(TOKEN);
  });

  it('still reads v2 envelopes once a primary key is set', () => {
    const envelope = encrypt(TOKEN, CONTEXT, LEGACY);

    expect(decrypt(envelope, CONTEXT, ONLY_B)).toBe(TOKEN);
  });

  it('reads a value written under the previous key during a rotation', () => {
    const envelope = encrypt(TOKEN, CONTEXT, WITH_A);

    expect(decrypt(envelope, CONTEXT, ROTATED_TO_B)).toBe(TOKEN);
  });

  it('names the missing key when a v3 key id is unknown', () => {
    const envelope = encrypt(TOKEN, CONTEXT, WITH_A);

    expect(() => decrypt(envelope, CONTEXT, ONLY_B)).toThrow(CredentialDecryptError);
    expect(() => decrypt(envelope, CONTEXT, ONLY_B)).toThrow('unknown key id');
  });

  it('re-wraps older envelopes under the primary key on write', () => {
    const v2 = encrypt(TOKEN, CONTEXT, LEGACY);
    const v3UnderA = encrypt(TOKEN, CONTEXT, WITH_A);

    const fromV2 = encryptOptional(v2, CONTEXT, WITH_A) as string;
    const fromA = encryptOptional(v3UnderA, CONTEXT, ROTATED_TO_B) as string;

    expect(fromV2.startsWith(`enc:v3:${WITH_A.primary?.id}:`)).toBe(true);
    expect(fromA.startsWith(`enc:v3:${ROTATED_TO_B.primary?.id}:`)).toBe(true);
    expect(decrypt(fromA, CONTEXT, ONLY_B)).toBe(TOKEN);
  });

  it('refuses a previous key without a primary key', () => {
    const config = {
      BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
      CREDENTIALS_ENCRYPTION_KEY_PREVIOUS: KEY_A,
    };

    expect(() => createCredentialKeyring(config)).toThrow(ConfigurationError);
    expect(() => createCredentialKeyring(config)).toThrow(
      'CREDENTIALS_ENCRYPTION_KEY_PREVIOUS requires CREDENTIALS_ENCRYPTION_KEY',
    );
  });

  it('refuses a primary key equal to BETTER_AUTH_SECRET', () => {
    const config = {
      BETTER_AUTH_SECRET: TEST_AUTH_SECRET,
      CREDENTIALS_ENCRYPTION_KEY: TEST_AUTH_SECRET,
    };

    expect(() => createCredentialKeyring(config)).toThrow(ConfigurationError);
    expect(() => createCredentialKeyring(config)).toThrow(
      'CREDENTIALS_ENCRYPTION_KEY must differ from BETTER_AUTH_SECRET',
    );
  });
});
