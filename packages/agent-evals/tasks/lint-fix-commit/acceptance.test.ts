import { describe, expect, it } from 'vitest';
import { escapeLikePattern } from '../../src/utils/escape-like-pattern.js';

describe('escapeLikePattern', () => {
  it('keeps its behavior', () => {
    expect(escapeLikePattern('')).toBe('');
    expect(escapeLikePattern('a%b_c\\')).toBe('a\\%b\\_c\\\\');
  });
});
