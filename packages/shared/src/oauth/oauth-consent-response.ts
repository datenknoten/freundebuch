import { type } from 'arktype';

/** Better Auth's next URL: the client callback, with a code or an access_denied error. */
export const OAuthConsentResponseSchema = type({
  redirect: 'boolean',
  url: 'string.url',
});

export type OAuthConsentResponse = typeof OAuthConsentResponseSchema.infer;
