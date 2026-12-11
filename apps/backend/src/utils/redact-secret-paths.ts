// Notification channels whose credential sits in the URL path:
// - Telegram: https://api.telegram.org/bot<token>/sendMessage
// - Discord: https://discord.com/api/webhooks/<id>/<token> (the webhook URL
//   is the credential; discordapp.com uses the same path)
// Outgoing-HTTP spans and breadcrumbs carry these URLs in their description,
// url attributes and messages.
const TELEGRAM_BOT_TOKEN = /\/bot[^/\s]+\//g;
const DISCORD_WEBHOOK = /\/api\/webhooks\/[^/\s?#]+\/[^/\s?#]+/g;

/** Redacts credentials in URL paths; safe for free text that contains URLs. */
export function redactSecretPaths(value: string) {
  return value
    .replace(TELEGRAM_BOT_TOKEN, '/bot[redacted]/')
    .replace(DISCORD_WEBHOOK, '/api/webhooks/[redacted]');
}
