import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { commitBodyRationale } from './commit-body-rationale';

const warn = vi.fn();

function runWith(message: string) {
  vi.stubGlobal('danger', { git: { commits: [{ message }] } });
  commitBodyRationale();
}

describe('commitBodyRationale', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('warn', warn);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['feat: Add x', 'fix(backend)!: Drop y\n\nCo-authored-by: A <a@example.com>\n'])(
    'warns about %j',
    (message) => {
      runWith(message);

      expect(warn).toHaveBeenCalledOnce();
    },
  );

  it.each([
    'refactor: Split x\n\nThe module grew two jobs.',
    'perf: Cache y\n\nBREAKING CHANGE: y is stale for 5 s.',
    'chore: Bump z',
  ])('accepts %j', (message) => {
    runWith(message);

    expect(warn).not.toHaveBeenCalled();
  });
});
