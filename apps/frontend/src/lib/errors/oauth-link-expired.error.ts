import { UnauthorizedError } from '@datenknoten/kit';

/** The signed OAuth query of the login page expired; the user must restart from the client. */
export class OAuthLinkExpiredError extends UnauthorizedError {
  public constructor() {
    super('The OAuth sign-in link has expired', { code: 'OAUTH_LINK_EXPIRED' });
  }
}
