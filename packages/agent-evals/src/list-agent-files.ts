import { basename } from 'node:path';
import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';

/** The tracked AGENTS.md files of a commit of this repository. */
export async function listAgentFiles(sha: string) {
  const output = await runChecked('git', ['ls-tree', '-r', '--name-only', sha], {
    cwd: REPO_ROOT,
  });
  return output.split('\n').filter((path) => basename(path) === 'AGENTS.md');
}
