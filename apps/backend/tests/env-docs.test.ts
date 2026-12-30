import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ConfigSchema } from '../src/config.js';
import { ENV_DOCS } from '../src/env-docs.js';
import { renderEnvTable } from '../src/utils/render-env-table.js';
import { replaceGeneratedBlock } from '../src/utils/replace-generated-block.js';
import { CONFIG_ENV_KEYS } from './helpers/setup-env.js';

const DOC = readFileSync(new URL('../../../docs/self-hosting.md', import.meta.url), 'utf8');

describe('environment variable docs', () => {
  it('match the table in docs/self-hosting.md (run `aube --filter @freundebuch/backend run docs:env`)', () => {
    const table = renderEnvTable(ConfigSchema.props, ENV_DOCS);

    expect(replaceGeneratedBlock(DOC, 'backend-env', table)).toBe(DOC);
  });

  it('cover exactly the variables that the test setup clears', () => {
    expect([...CONFIG_ENV_KEYS].sort()).toEqual(Object.keys(ENV_DOCS).sort());
  });
});
