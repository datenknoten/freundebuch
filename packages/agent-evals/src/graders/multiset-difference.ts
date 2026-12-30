import type { Violation } from './violation.js';

/** The findings of `after` that `before` does not have, counting each key as often as it occurs. */
export function multisetDifference(after: readonly Violation[], before: readonly Violation[]) {
  const remaining = new Map<string, number>();
  for (const { key } of before) {
    remaining.set(key, (remaining.get(key) ?? 0) + 1);
  }
  function isUnmatched({ key }: Violation) {
    const count = remaining.get(key) ?? 0;
    if (count === 0) {
      return true;
    }
    remaining.set(key, count - 1);
    return false;
  }
  return after.filter(isUnmatched);
}
