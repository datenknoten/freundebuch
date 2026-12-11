import type * as Sentry from '@sentry/node';
import { describe, expect, it } from 'vitest';
import { redactUrl } from '../../src/utils/redact-url.js';
import { redactUrlAttributes } from '../../src/utils/redact-url-attributes.js';
import { scrubBreadcrumb } from '../../src/utils/scrub-breadcrumb.js';
import { scrubErrorEvent } from '../../src/utils/scrub-error-event.js';
import { SENSITIVE_LOG_KEYS } from '../../src/utils/sensitive-log-keys.js';

const TELEGRAM_URL = 'https://api.telegram.org/bot123456:AAHsecret/sendMessage';
const TELEGRAM_URL_REDACTED = 'https://api.telegram.org/bot[redacted]/sendMessage';

/**
 * Error events are built by Sentry, so the fixtures are deliberately partial:
 * even `contexts.trace` requires span/trace ids that say nothing about
 * scrubbing.
 */
function errorEvent(partial: Record<string, unknown>) {
  return partial as unknown as Sentry.ErrorEvent;
}

describe('redactUrl', () => {
  it('replaces the bot token in a Telegram request path', () => {
    expect(redactUrl(TELEGRAM_URL)).toBe(TELEGRAM_URL_REDACTED);
  });

  it('replaces the id and token of a Discord webhook', () => {
    expect(redactUrl('https://discord.com/api/webhooks/123/abc-DEF_1')).toBe(
      'https://discord.com/api/webhooks/[redacted]',
    );
  });

  it('drops the query string and fragment', () => {
    expect(redactUrl('GET https://app.example/api/friends/search?q=Alice#x')).toBe(
      'GET https://app.example/api/friends/search',
    );
  });

  it('leaves unrelated URLs alone', () => {
    expect(redactUrl('https://example.com/robot/list')).toBe('https://example.com/robot/list');
  });
});

describe('redactUrlAttributes', () => {
  it('redacts URL attributes and drops query attributes', () => {
    const data: Record<string, unknown> = {
      'url.full': 'https://discord.com/api/webhooks/1/t',
      'url.query': 'q=x',
    };

    redactUrlAttributes(data);

    expect(data).toEqual({ 'url.full': 'https://discord.com/api/webhooks/[redacted]' });
  });
});

describe('scrubBreadcrumb', () => {
  it('redacts the token in an outgoing-http breadcrumb', () => {
    const crumb = scrubBreadcrumb({
      category: 'http',
      data: { url: TELEGRAM_URL, method: 'POST' },
    });

    expect(crumb.data).toEqual({ url: TELEGRAM_URL_REDACTED, method: 'POST' });
  });

  it('drops the query and fragment the SDK stores beside the breadcrumb URL', () => {
    const crumb = scrubBreadcrumb({
      category: 'http',
      data: {
        url: 'https://nominatim.openstreetmap.org/search',
        'http.query': '?street=Main+1&city=Berlin',
        'http.fragment': '#x',
        method: 'GET',
      },
    });

    expect(crumb.data).toEqual({
      url: 'https://nominatim.openstreetmap.org/search',
      method: 'GET',
    });
  });

  it('redacts the token in a breadcrumb message', () => {
    const crumb = scrubBreadcrumb({ message: `POST ${TELEGRAM_URL}` });

    expect(crumb.message).toBe(`POST ${TELEGRAM_URL_REDACTED}`);
  });

  it('redacts a Discord webhook in a breadcrumb message', () => {
    const crumb = scrubBreadcrumb({ message: 'POST https://discord.com/api/webhooks/1/t' });

    expect(crumb.message).toBe('POST https://discord.com/api/webhooks/[redacted]');
  });

  it('passes a breadcrumb without data or message through', () => {
    expect(scrubBreadcrumb({ category: 'console' })).toEqual({ category: 'console' });
  });
});

describe('scrubErrorEvent', () => {
  /**
   * scheduler.ts captures delivery failures with Sentry.captureException; the
   * error event carries the auto-instrumented outgoing-http breadcrumb, which
   * neither beforeSendLog nor beforeSendTransaction ever sees.
   */
  it('redacts the token in breadcrumbs', () => {
    const event = scrubErrorEvent(
      errorEvent({ breadcrumbs: [{ category: 'http', data: { url: TELEGRAM_URL } }] }),
    );

    expect(event.breadcrumbs?.[0]?.data?.url).toBe(TELEGRAM_URL_REDACTED);
  });

  it('redacts the token in the inherited trace context', () => {
    const event = scrubErrorEvent(
      errorEvent({
        contexts: { trace: { data: { 'http.url': TELEGRAM_URL, url: TELEGRAM_URL } } },
      }),
    );

    expect(event.contexts?.trace?.data).toEqual({
      'http.url': TELEGRAM_URL_REDACTED,
      url: TELEGRAM_URL_REDACTED,
    });
  });

  it('redacts the token in the request url', () => {
    const event = scrubErrorEvent(errorEvent({ request: { url: TELEGRAM_URL } }));

    expect(event.request?.url).toBe(TELEGRAM_URL_REDACTED);
  });

  it('drops the query from the request', () => {
    const event = scrubErrorEvent(
      errorEvent({
        request: { url: 'https://app.example/api/friends/search?q=Alice', query_string: 'q=Alice' },
      }),
    );

    expect(event.request).toEqual({ url: 'https://app.example/api/friends/search' });
  });

  it('drops sensitive extras', () => {
    const event = scrubErrorEvent(
      errorEvent({ extra: { email: 'a@example.com', resetUrl: 'https://x/reset', friendId: 7 } }),
    );

    expect(event.extra).toEqual({ friendId: 7 });
    expect(SENSITIVE_LOG_KEYS).toContain('resetUrl');
  });

  it('handles an event with none of the carriers present', () => {
    expect(() => scrubErrorEvent(errorEvent({}))).not.toThrow();
  });
});
