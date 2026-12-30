import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from './repo-root';

/** The files that git tracks and that match the pathspecs, relative to the repository root. */
export function trackedFiles(...pathspecs: string[]) {
  return execFileSync('git', ['ls-files', '--', ...pathspecs], {
    cwd: REPO_ROOT,
    encoding: 'utf-8',
  })
    .split('\n')
    .filter((path) => path !== '');
}
