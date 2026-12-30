import { type } from 'arktype';

// Telegram's token format is `<bot id>:<secret>`. The token becomes a path
// segment of the API URL (`/bot<token>/sendMessage`), so anything else, such
// as `/` or `..`, would let a stored value redirect the request to another
// API path.
const BotTokenType = type(/^\d+:[A-Za-z0-9_-]+$/);

export const TelegramCredentialsSchema = type({
  botToken: BotTokenType,
  chatId: 'string > 0',
});

export type TelegramCredentials = typeof TelegramCredentialsSchema.infer;

/** Partial because tokens are never returned to the client. */
export const TelegramCredentialsUpdateSchema = type({
  'botToken?': BotTokenType,
  'chatId?': 'string > 0',
});

export type TelegramCredentialsUpdate = typeof TelegramCredentialsUpdateSchema.infer;
