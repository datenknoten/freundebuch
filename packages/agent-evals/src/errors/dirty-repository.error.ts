import { AppError } from '@datenknoten/kit';

/** The clones check out commits, so uncommitted changes would be missing from a run. */
export class DirtyRepositoryError extends AppError {
  constructor(status: string) {
    super(`Commit or remove these changes before a run:\n${status}`, { code: 'DIRTY_REPOSITORY' });
  }
}
