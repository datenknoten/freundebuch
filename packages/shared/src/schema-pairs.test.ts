import { describe, expect, it } from 'vitest';

const sources: Record<string, string> = import.meta.glob(
  ['./**/*.ts', '!./**/*.test.ts', '!./**/*-schema.ts'],
  { query: '?raw', import: 'default', eager: true },
);
const SCHEMA_DECLARATION = /^export const (\w+)Schema = type\(/gm;

function findUnpairedSchemas([path, source]: [string, string]) {
  return [...source.matchAll(SCHEMA_DECLARATION)]
    .map((match) => match[1])
    .filter((name) => new RegExp(`^export type ${name}\\b`, 'm').test(source) === false)
    .map((name) => `${path}: add \`export type ${name} = typeof ${name}Schema.infer;\``);
}

describe('every `XSchema = type(...)` has `export type X` beside it (`*-schema.ts` files are exempt: scalar building blocks)', () => {
  it('pairs each schema with its inferred type', () => {
    expect(Object.entries(sources).flatMap(findUnpairedSchemas)).toEqual([]);
  });
});
