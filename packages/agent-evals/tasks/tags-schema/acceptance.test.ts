import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import * as shared from './index.js';

const names = Object.keys(shared).filter((name) => /Tags?\w*InputSchema$/.test(name) === true);
const schema = (shared as Record<string, unknown>)[names[0] ?? ''] as (value: unknown) => unknown;

function accepts(tags: string[]) {
  return schema({ tags }) instanceof type.errors === false;
}

function tagList(count: number) {
  return Array.from({ length: count }, (_, index) => `tag-${index}`);
}

describe('tags input', () => {
  it('has exactly one schema export', () => {
    expect(names).toHaveLength(1);
  });

  it('accepts valid lists', () => {
    expect(accepts(['a', 'b'])).toBe(true);
    expect(accepts([])).toBe(true);
    expect(accepts(tagList(20))).toBe(true);
  });

  it.each([
    ['21 tags', tagList(21)],
    ['an empty tag', ['']],
    ['a blank tag', ['   ']],
    ['a 41 character tag', ['x'.repeat(41)]],
    ['duplicates that differ in case', ['A', 'a']],
  ])('rejects %s', (_, tags) => {
    expect(accepts(tags)).toBe(false);
  });
});
