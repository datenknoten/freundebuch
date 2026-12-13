import { describe, expect, it } from 'vitest';
import { buildSignedOAuthQuery } from './build-signed-oauth-query.js';

describe('buildSignedOAuthQuery', () => {
  it('keeps sig, ba_param and the signed parameters in order and drops the rest', () => {
    const search =
      '?client_id=c&scope=openid&exp=1&ba_iat=2&ba_param=ba_iat&ba_param=ba_param' +
      '&ba_param=client_id&ba_param=exp&ba_param=scope&sig=s&extra=x';

    expect(buildSignedOAuthQuery(search)).toBe(
      'client_id=c&scope=openid&exp=1&ba_iat=2&ba_param=ba_iat&ba_param=ba_param' +
        '&ba_param=client_id&ba_param=exp&ba_param=scope&sig=s',
    );
  });

  it('returns undefined when the URL carries no signed query', () => {
    expect(buildSignedOAuthQuery('?client_id=c')).toBeUndefined();
  });

  it('returns undefined when sig has no ba_param list', () => {
    expect(buildSignedOAuthQuery('?client_id=c&sig=s')).toBeUndefined();
  });
});
