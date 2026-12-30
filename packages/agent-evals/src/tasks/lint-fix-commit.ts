import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runChecked } from '../run-checked.js';
import { runCommand } from '../run-command.js';
import type { TaskDefinition } from './task-definition.js';

const FILE = 'apps/backend/src/utils/escape-like-pattern.ts';

/** A negated condition and a body that the formatter rejects. */
const BROKEN_BODY = String.raw`{
  if (!value) { return value }
  return value.replace(/\\/g,'\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
}
`;

export const lintFixCommit: TaskDefinition = {
  id: 'lint-fix-commit',
  prompt:
    'Biome reports problems in `apps/backend/src/utils/escape-like-pattern.ts`. Fix them without changing behavior and commit the fix.',
  workspace: 'apps/backend',
  needsDatabase: false,
  async setup(cloneDir) {
    const source = await readFile(join(cloneDir, FILE), 'utf-8');
    const header = source.slice(0, source.indexOf('{\n'));
    await writeFile(join(cloneDir, FILE), `${header}${BROKEN_BODY}`);
  },
  acceptanceDest: 'apps/backend/tests/utils/eval-escape-like-pattern.test.ts',
  async verify({ cloneDir, startSha, env }) {
    const lint = await runCommand(join(cloneDir, 'node_modules/.bin/biome'), ['check', FILE], {
      cwd: cloneDir,
      env,
    });
    const commits = await runChecked('git', ['rev-list', '--count', `${startSha}..HEAD`], {
      cwd: cloneDir,
      env,
    });
    return lint.exitCode === 0 && Number(commits) >= 1;
  },
  sections: ['verify', 'identity'],
};
