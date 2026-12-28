import { ConfigurationError } from '@datenknoten/kit';
import { describe, expect, it } from 'vitest';
import { loadClientConfig } from './config.js';

describe('loadClientConfig', () => {
  describe('with an empty environment', () => {
    it('applies the defaults: same-origin API, info logging', () => {
      expect(loadClientConfig({})).toEqual({ PUBLIC_API_URL: '', PUBLIC_LOG_LEVEL: 'info' });
    });
  });

  describe('with variables set', () => {
    it('keeps declared variables and drops undeclared ones', () => {
      const config = loadClientConfig({
        PUBLIC_API_URL: 'http://api.test',
        PUBLIC_LOG_LEVEL: 'debug',
        PUBLIC_OTHER: 'x',
      });

      expect(config).toEqual({
        PUBLIC_API_URL: 'http://api.test',
        PUBLIC_LOG_LEVEL: 'debug',
      });
    });
  });

  describe('with an invalid log level', () => {
    it('throws ConfigurationError naming the variable', () => {
      expect(() => loadClientConfig({ PUBLIC_LOG_LEVEL: 'loud' })).toThrow(ConfigurationError);
      expect(() => loadClientConfig({ PUBLIC_LOG_LEVEL: 'loud' })).toThrow(/PUBLIC_LOG_LEVEL/);
    });
  });
});
