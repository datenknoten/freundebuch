import { type } from 'arktype';

export const DiscordCredentialsSchema = type({
  webhookUrl: /^https:\/\/discord(app)?\.com\/api\/webhooks\/.+\/.+/,
});

export type DiscordCredentials = typeof DiscordCredentialsSchema.infer;

export const DiscordCredentialsUpdateSchema = type({
  'webhookUrl?': /^https:\/\/discord(app)?\.com\/api\/webhooks\/.+\/.+/,
});

export type DiscordCredentialsUpdate = typeof DiscordCredentialsUpdateSchema.infer;
