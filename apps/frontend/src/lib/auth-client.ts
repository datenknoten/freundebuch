import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/svelte';

/** An empty `baseUrl` keeps Better Auth on the page's own origin. */
export function createAppAuthClient(baseUrl: string) {
  return createAuthClient({
    baseURL: baseUrl === '' ? undefined : baseUrl,
    plugins: [
      passkeyClient(),
      // Adds the signed OAuth query to sign-in requests, so the server resumes
      // the authorization after login.
      oauthProviderClient(),
    ],
  });
}

export type AuthClient = ReturnType<typeof createAppAuthClient>;
