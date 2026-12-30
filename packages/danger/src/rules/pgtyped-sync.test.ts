import { existsSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { pgtypedSync } from './pgtyped-sync';

vi.mock('node:fs', () => ({ existsSync: vi.fn() }));

const fail = vi.fn();
const SQL = 'apps/backend/src/models/queries/friends.sql';
const QUERIES = 'apps/backend/src/models/queries/friends.queries.ts';

function runWith(modified: string[], deleted: string[] = []) {
  vi.stubGlobal('danger', {
    git: { created_files: [], modified_files: modified, deleted_files: deleted },
  });
  pgtypedSync();
}

describe('pgtypedSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('fail', fail);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('fails a changed .sql without its generated file', () => {
    runWith([SQL]);

    expect(fail).toHaveBeenCalledWith(
      '`friends.sql` changed but `friends.queries.ts` did not; run `aube pgtyped` against a migrated database and commit the output.',
    );
  });

  it('passes when both change', () => {
    runWith([SQL, QUERIES]);

    expect(fail).not.toHaveBeenCalled();
  });

  it('fails a deleted .sql whose generated file stays', () => {
    vi.mocked(existsSync).mockReturnValue(true);

    runWith([], [SQL]);

    expect(fail).toHaveBeenCalledOnce();
  });

  it('passes a deleted .sql whose generated file is gone', () => {
    vi.mocked(existsSync).mockReturnValue(false);

    runWith([], [SQL, QUERIES]);

    expect(fail).not.toHaveBeenCalled();
  });
});
