import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changelogOwnedByRelease } from './changelog-owned-by-release';

const fail = vi.fn();

function runWith(modifiedFiles: string[]) {
  vi.stubGlobal('danger', { git: { modified_files: modifiedFiles } });
  changelogOwnedByRelease();
}

describe('changelogOwnedByRelease', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fails a hand edit of the changelog', () => {
    runWith(['CHANGELOG.md']);

    expect(fail).toHaveBeenCalledOnce();
  });

  it('passes other files', () => {
    runWith(['docs/CHANGELOG.md', 'README.md']);

    expect(fail).not.toHaveBeenCalled();
  });
});
