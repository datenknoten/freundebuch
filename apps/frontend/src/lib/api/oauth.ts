import {
  type OAuthConsentInputSchema,
  OAuthConsentResponseSchema,
  OAuthPublicClientResponseSchema,
} from '$shared';
import type { ApiClient } from './api-client.js';

export interface OAuthApiOptions {
  client: ApiClient;
}

/** The consent step of the OAuth flow that MCP clients start. */
export class OAuthApi {
  private readonly client: ApiClient;

  public constructor(options: OAuthApiOptions) {
    this.client = options.client;
  }

  public getClient(clientId: string) {
    return this.client.request(
      OAuthPublicClientResponseSchema,
      `/api/auth/oauth2/public-client?client_id=${encodeURIComponent(clientId)}`,
    );
  }

  /** Resolves the client callback to redirect to, for a grant and for a denial alike. */
  public submitConsent(oauthQuery: string, isAccepted: boolean) {
    const input = {
      accept: isAccepted,
      oauth_query: oauthQuery,
    } satisfies typeof OAuthConsentInputSchema.inferIn;
    return this.client.request(OAuthConsentResponseSchema, '/api/auth/oauth2/consent', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }
}
