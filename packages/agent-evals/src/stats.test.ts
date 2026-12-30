import { describe, expect, it } from 'vitest';
import { bootstrapInterval } from './bootstrap-interval.js';
import { wilsonInterval } from './wilson-interval.js';

describe('wilsonInterval', () => {
  it('stays inside [0, 1] and keeps width when every run passes', () => {
    const interval = wilsonInterval(3, 3);

    expect(interval.rate).toBe(1);
    expect(interval.high).toBe(1);
    expect(interval.low).toBeCloseTo(0.4385, 4);
  });

  it('matches the textbook value for half of ten', () => {
    const interval = wilsonInterval(5, 10);

    expect(interval.low).toBeCloseTo(0.2366, 4);
    expect(interval.high).toBeCloseTo(0.7634, 4);
  });
});

describe('bootstrapInterval', () => {
  it('has no width for constant groups', () => {
    expect(bootstrapInterval([2, 2, 2], [1, 1], 1)).toEqual({ difference: 1, low: 1, high: 1 });
  });

  it('surrounds the difference of the means and repeats with the seed', () => {
    const interval = bootstrapInterval([0, 1, 2, 3], [0, 0, 1, 1], 7);

    expect(interval.difference).toBe(1);
    expect(interval.low).toBeLessThan(1);
    expect(interval.high).toBeGreaterThan(1);
    expect(bootstrapInterval([0, 1, 2, 3], [0, 0, 1, 1], 7)).toEqual(interval);
  });
});
