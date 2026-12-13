import { type } from 'arktype';

/** The fields of Better Auth's `/oauth2/public-client` answer that the consent screen reads. */
export const OAuthPublicClientResponseSchema = type({
  client_id: 'string',
  'client_name?': 'string',
});

export type OAuthPublicClientResponse = typeof OAuthPublicClientResponseSchema.infer;
