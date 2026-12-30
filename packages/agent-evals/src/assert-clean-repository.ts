import { DirtyRepositoryError } from './errors/dirty-repository.error.js';
import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';

/**
 * Checks that the main repository holds no uncommitted change; the results folder of the
 * harness does not count, so that a batch can be resumed.
 *
 * @throws {DirtyRepositoryError} when there are changes.
 */
export async function assertCleanRepository() {
  const status = await runChecked(
    'git',
    ['status', '--porcelain', '--', '.', ':(exclude)packages/agent-evals/results'],
    { cwd: REPO_ROOT },
  );
  if (status !== '') {
    throw new DirtyRepositoryError(status);
  }
}
