import type pg from 'pg';
import { ResourceNotFoundError } from '../errors/resource-not-found.error.js';
import {
  deleteOAuthTokenByRefreshToken,
  getOAuthClientByClientId,
  getOAuthConsentScopes,
} from '../models/queries/oauth.queries.js';

export interface OAuthClientsServiceOptions {
  db: pg.Pool;
}

export interface OAuthClientDisplay {
  clientId: string;
  name: string;
  icon: string | null;
  redirectHosts: string[];
}

/** Unique hosts of a comma-separated redirect URL list; unparsable entries are skipped. */
function toRedirectHosts(redirectUrls: string) {
  const hosts = new Set<string>();
  for (const entry of redirectUrls.split(',')) {
    try {
      hosts.add(new URL(entry.trim()).host);
    } catch {
      // Not a URL: nothing to show for it.
    }
  }
  return [...hosts];
}

/** Reads registered OAuth clients and stored consents for the authorization flow. */
export class OAuthClientsService {
  private readonly db: pg.Pool;

  public constructor(options: OAuthClientsServiceOptions) {
    this.db = options.db;
  }

  public async getClientDisplay(clientId: string) {
    const [client] = await getOAuthClientByClientId.run({ clientId }, this.db);

    if (client === undefined) {
      throw new ResourceNotFoundError('OAuth client', clientId);
    }

    return {
      clientId,
      name: client.name,
      icon: client.icon ?? null,
      redirectHosts: toRedirectHosts(client.redirect_urls),
    } satisfies OAuthClientDisplay;
  }

  /** True when the user already consented to every requested scope for this client. */
  public async hasConsent(clientId: string, userId: string, requestedScopes: string[]) {
    const rows = await getOAuthConsentScopes.run({ clientId, userId }, this.db);

    for (const row of rows) {
      const granted = (row.scopes ?? '').split(/\s+/);
      if (requestedScopes.every((scope) => granted.includes(scope)) === true) {
        return true;
      }
    }
    return false;
  }

  /** Deletes the token row of a used refresh token, so it cannot be replayed. */
  public async revokeRefreshToken(refreshTokenHash: string) {
    await deleteOAuthTokenByRefreshToken.run({ refreshTokenHash }, this.db);
  }
}
