import { type } from 'arktype';

export const OAuthClientResponseSchema = type({
  clientId: 'string',
  name: 'string',
  icon: 'string | null',
  /** Hosts of the registered redirect URIs: the one value a client cannot fake. */
  redirectHosts: 'string[]',
});

export type OAuthClientResponse = typeof OAuthClientResponseSchema.infer;
