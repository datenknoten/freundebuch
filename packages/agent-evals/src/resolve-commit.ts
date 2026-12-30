import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';

/** The full SHA of a ref of this repository. */
export async function resolveCommit(ref: string) {
  const sha = await runChecked('git', ['rev-parse', '--verify', `${ref}^{commit}`], {
    cwd: REPO_ROOT,
  });
  return sha.trim();
}
