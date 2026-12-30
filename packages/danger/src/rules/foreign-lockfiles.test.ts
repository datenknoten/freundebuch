import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { foreignLockfiles } from './foreign-lockfiles';

const fail = vi.fn();

function runWith(createdFiles: string[]) {
  vi.stubGlobal('danger', { git: { created_files: createdFiles } });
  foreignLockfiles();
}

describe('foreignLockfiles', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fails a new package-lock.json in any folder', () => {
    runWith(['apps/frontend/package-lock.json']);

    expect(fail).toHaveBeenCalledWith(
      '`apps/frontend/package-lock.json`: this repo installs with aube only (`aube-lock.yaml`).',
    );
  });

  it('passes the aube lockfile', () => {
    runWith(['aube-lock.yaml']);

    expect(fail).not.toHaveBeenCalled();
  });
});
