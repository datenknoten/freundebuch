import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noFixupCommits } from './no-fixup-commits';

const fail = vi.fn();

function runWith(messages: string[]) {
  vi.stubGlobal('danger', { git: { commits: messages.map((message) => ({ message })) } });
  noFixupCommits();
}

describe('noFixupCommits', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['fixup! feat: Add x', 'squash! feat: Add x', 'amend! feat: Add x'])(
    'fails %s',
    (message) => {
      runWith([message]);

      expect(fail).toHaveBeenCalledWith(
        `Commit "${message}" is a fixup; squash it with \`git rebase -i --autosquash main\` before review.`,
      );
    },
  );

  it('passes a commit that only mentions a fixup', () => {
    runWith(['docs: Explain fixup! commits']);

    expect(fail).not.toHaveBeenCalled();
  });
});
