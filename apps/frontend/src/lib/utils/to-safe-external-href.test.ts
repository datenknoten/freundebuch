import { describe, expect, it } from 'vitest';
import { toSafeExternalHref } from './to-safe-external-href.js';

describe('toSafeExternalHref', () => {
  it.each(['https://a.example', 'http://a.example/path?q=1'])(
    'keeps the http(s) URL %s',
    (value) => {
      expect(toSafeExternalHref(value)).toBe(value);
    },
  );

  it.each(['javascript:alert(1)', 'JaVaScRiPt:x', 'data:text/html,x', 'not a url', ''])(
    'refuses %s',
    (value) => {
      expect(toSafeExternalHref(value)).toBeUndefined();
    },
  );

  it('refuses a missing value', () => {
    expect(toSafeExternalHref(undefined)).toBeUndefined();
    expect(toSafeExternalHref(null)).toBeUndefined();
  });
});
