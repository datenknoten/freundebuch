import { describe, expect, it } from 'vitest';
import { multisetDifference } from './multiset-difference.js';

function findings(...keys: string[]) {
  return keys.map((key) => ({ grader: 'biome', key }));
}

describe('multisetDifference', () => {
  it('counts a second finding with the same key as new', () => {
    const after = findings('a', 'a', 'b');

    expect(multisetDifference(after, findings('a', 'c'))).toEqual(findings('a', 'b'));
  });

  it('finds nothing new when the run only removed findings', () => {
    expect(multisetDifference(findings('a'), findings('a', 'a', 'b'))).toEqual([]);
  });
});
