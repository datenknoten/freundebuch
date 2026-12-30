import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '../repo-root.js';
import { runChecked } from '../run-checked.js';

/** The checks of the new ref. Every clone is graded with them, whatever its own checks say. */
const GRADER_PATHS = [
  'biome.json',
  'biome-plugins',
  'apps/frontend/src/source-conventions.test.ts',
  'apps/frontend/src/lib/i18n/locales.test.ts',
  'packages/shared/src/index.test.ts',
  'packages/shared/src/schema-pairs.test.ts',
  'packages/shared/src/response-ids.test.ts',
  'apps/backend/tests/sql-conventions.test.ts',
  'apps/backend/tests/sql-tenancy.test.ts',
  'apps/backend/tests/integration/schema-conventions.test.ts',
];

/**
 * Data of a check that a correct change extends, such as a new user-owned table. A clone that
 * has it keeps its own; the schema test holds it to the database.
 */
const GRADER_DATA = 'apps/backend/tests/user-owned-tables.ts';

export async function copyGraderFiles(cloneDir: string, newSha: string) {
  const paths =
    existsSync(join(cloneDir, GRADER_DATA)) === true
      ? GRADER_PATHS
      : [...GRADER_PATHS, GRADER_DATA];
  const listing = await runChecked(
    'git',
    ['ls-tree', '-r', '--name-only', newSha, '--', ...paths],
    { cwd: REPO_ROOT },
  );
  for (const path of listing.split('\n').filter((line) => line !== '')) {
    const content = await runChecked('git', ['show', `${newSha}:${path}`], { cwd: REPO_ROOT });
    await mkdir(dirname(join(cloneDir, path)), { recursive: true });
    await writeFile(join(cloneDir, path), content);
  }
}
