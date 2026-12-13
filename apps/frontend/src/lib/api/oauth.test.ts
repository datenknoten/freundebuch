import { ValidationError } from '@datenknoten/kit';
import { createRootLogger } from '@datenknoten/kit/logger';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { itemAt } from '$lib/test/item-at.js';
import { ApiClient } from './api-client.js';
import { OAuthApi } from './oauth.js';

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}

async function stayUnauthenticated() {
  return false;
}

function createClient() {
  return new ApiClient({
    baseUrl: '',
    logger: createRootLogger({ LOG_LEVEL: 'silent' }),
    onUnauthorized: stayUnauthenticated,
  });
}

function sentRequest() {
  return itemAt(fetchMock.mock.calls, 0);
}

function createApi() {
  return new OAuthApi({ client: createClient() });
}

describe('OAuthApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('getClient', () => {
    it('requests the public client by query parameter and returns its name', async () => {
      const client = { client_id: 'c1', client_name: 'Claude' };
      fetchMock.mockResolvedValueOnce(jsonResponse(client));

      await expect(createApi().getClient('c1')).resolves.toEqual(client);
      expect(String(sentRequest()[0])).toBe('/api/auth/oauth2/public-client?client_id=c1');
    });
  });

  describe('submitConsent', () => {
    it('sends the decision with the signed OAuth query', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({ redirect: true, url: 'https://client.example/cb?code=x' }),
      );

      const consent = await createApi().submitConsent('q', true);

      expect(consent.url).toBe('https://client.example/cb?code=x');
      expect(JSON.parse(String(sentRequest()[1]?.body))).toEqual({
        accept: true,
        oauth_query: 'q',
      });
    });

    it('throws ValidationError when the redirect is no URL', async () => {
      fetchMock.mockResolvedValueOnce(jsonResponse({ redirect: true, url: 'not a url' }));

      await expect(createApi().submitConsent('q', false)).rejects.toBeInstanceOf(ValidationError);
    });
  });
});
