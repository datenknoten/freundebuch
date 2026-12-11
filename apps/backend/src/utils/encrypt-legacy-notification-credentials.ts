import type pg from 'pg';
import type { Logger } from 'pino';
import { type CredentialColumn, credentialContext } from './credential-context.js';
import type { CredentialKeyring } from './credential-keyring.js';
import { credentialWritePrefix } from './credential-write-prefix.js';
import { encrypt } from './encrypt.js';
import { tryDecrypt } from './try-decrypt.js';

interface LegacyCredentialRow {
  id: string | number;
  user_external_id: string;
  telegram_bot_token: string | null;
  matrix_access_token: string | null;
  discord_webhook_url: string | null;
}

/**
 * Bring notification-channel credentials up to the current envelope: plaintext
 * rows written before this module existed, v1 rows written before the context
 * binding, and rows under an older key (v2 once CREDENTIALS_ENCRYPTION_KEY is
 * set, v3 under CREDENTIALS_ENCRYPTION_KEY_PREVIOUS after a rotation).
 *
 * Idempotent: rows already fully on the current write envelope are not
 * selected. A value that does not decrypt (the secret was rotated) is left
 * exactly as it is — rewriting it would destroy the ciphertext the user might
 * still recover, and the UI already degrades to `****` until they re-enter
 * it. Returns the number of rows rewritten.
 */
export async function encryptLegacyNotificationCredentials(
  db: pg.Pool,
  logger: Logger,
  keyring: CredentialKeyring,
) {
  const writePrefix = credentialWritePrefix(keyring);
  // The prefix holds only letters, digits, hex and colons: no LIKE wildcards.
  const { rows } = await db.query<LegacyCredentialRow>(
    `SELECT nc.id,
            u.external_id AS user_external_id,
            nc.telegram_bot_token,
            nc.matrix_access_token,
            nc.discord_webhook_url
       FROM system.notification_channels nc
       INNER JOIN auth.users u ON nc.user_id = u.id
      WHERE (nc.telegram_bot_token IS NOT NULL AND nc.telegram_bot_token NOT LIKE $1)
         OR (nc.matrix_access_token IS NOT NULL AND nc.matrix_access_token NOT LIKE $1)
         OR (nc.discord_webhook_url IS NOT NULL AND nc.discord_webhook_url NOT LIKE $1)`,
    [`${writePrefix}%`],
  );

  let rewritten = 0;

  for (const row of rows) {
    function upgrade(value: string | null, column: CredentialColumn) {
      if (value === null || value.startsWith(writePrefix) === true) {
        return value;
      }
      const context = credentialContext(row.user_external_id, column);
      const plain = tryDecrypt(value, context, keyring);
      if (plain === null) {
        logger.warn(
          { channelId: row.id, column },
          'Credential could not be re-encrypted; user must re-enter it',
        );
        return value;
      }
      return encrypt(plain, context, keyring);
    }

    const telegramBotToken = upgrade(row.telegram_bot_token, 'telegram_bot_token');
    const matrixAccessToken = upgrade(row.matrix_access_token, 'matrix_access_token');
    const discordWebhookUrl = upgrade(row.discord_webhook_url, 'discord_webhook_url');

    // `upgrade` returns its input unchanged unless it re-encrypted the value.
    const hasChanged =
      telegramBotToken !== row.telegram_bot_token ||
      matrixAccessToken !== row.matrix_access_token ||
      discordWebhookUrl !== row.discord_webhook_url;
    if (hasChanged === false) {
      continue;
    }

    await db.query(
      `UPDATE system.notification_channels
          SET telegram_bot_token = $2, matrix_access_token = $3, discord_webhook_url = $4
        WHERE id = $1`,
      [row.id, telegramBotToken, matrixAccessToken, discordWebhookUrl],
    );
    rewritten += 1;
  }

  if (rewritten > 0) {
    logger.info({ count: rewritten }, 'Encrypted legacy notification channel credentials at rest');
  }

  return rewritten;
}
