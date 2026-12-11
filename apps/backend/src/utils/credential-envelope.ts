/**
 * Encryption of third-party credentials at rest.
 *
 * Notification channels store bot tokens and webhook URLs that let the holder
 * post as the user, so a database dump must not be enough to use them. Values
 * are wrapped in an AES-256-GCM envelope keyed by a value that only lives in
 * the environment, never in the database (see utils/credential-keyring.ts).
 *
 * Envelopes, all parts base64url except the key id:
 * - `enc:v3:<keyId>:<iv>:<tag>:<ciphertext>`: written when
 *   CREDENTIALS_ENCRYPTION_KEY is set. The key id names the key that wrote
 *   the value, so keys can rotate without losing stored credentials.
 * - `enc:v2:<iv>:<tag>:<ciphertext>`: keyed by HKDF(BETTER_AUTH_SECRET);
 *   written when no dedicated key is set.
 * - `enc:v1:` rows: like v2, but without associated data. Still readable;
 *   every write upgrades them.
 *
 * v2 and v3 authenticate a context string (`credentialContext`) as GCM
 * associated data, binding every ciphertext to one user and one column: an
 * attacker with write access to the database cannot move a working credential
 * onto another account or into another column, because the tag no longer
 * verifies.
 *
 * Without CREDENTIALS_ENCRYPTION_KEY, rotating `BETTER_AUTH_SECRET` makes
 * stored credentials undecryptable — see `docs/self-hosting.md`. With it,
 * rotate like this: set the new key, move the old one to
 * CREDENTIALS_ENCRYPTION_KEY_PREVIOUS, restart. The boot backfill re-wraps
 * every value under the new key; then drop the previous key.
 */

export const ENVELOPE_PREFIX_V1 = 'enc:v1:';
export const ENVELOPE_PREFIX_V2 = 'enc:v2:';
export const ENVELOPE_PREFIX_V3 = 'enc:v3:';
export const ALGORITHM = 'aes-256-gcm';
export const IV_BYTES = 12;
