import { describe, expect, it } from 'vitest';

const sources: Record<string, string> = import.meta.glob(['./**/*.ts', '!./**/*.test.ts'], {
  query: '?raw',
  import: 'default',
  eager: true,
});
const EXPORTS_TYPE_OR_SCHEMA = /^export (?:(?:type|interface) |const \w+Schema\b)/m;

function isMissingFromIndex(path: string) {
  if (path === './index.ts' || EXPORTS_TYPE_OR_SCHEMA.test(sources[path]) === false) {
    return false;
  }
  return sources['./index.ts'].includes(`from '${path.replace(/\.ts$/, '.js')}';`) === false;
}

describe('public entry point', () => {
  it('re-exports every module that exports a type or a schema', () => {
    const missing = Object.keys(sources).filter(isMissingFromIndex);

    expect(missing, 'add `export * from "./<module>.js"` to src/index.ts').toEqual([]);
  });
});
