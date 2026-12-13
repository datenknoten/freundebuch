import { type } from 'arktype';

export const OAuthConsentInputSchema = type({
  accept: 'boolean',
  oauth_query: 'string',
});

export type OAuthConsentInput = typeof OAuthConsentInputSchema.infer;
