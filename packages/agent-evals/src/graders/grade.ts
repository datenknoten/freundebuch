import { buildChildEnv } from '../build-child-env.js';
import { runCommand } from '../run-command.js';
import { gradeBiome } from './biome.js';
import { copyGraderFiles } from './copy-grader-files.js';
import { gradeDanger } from './danger.js';
import { gradeDatabase } from './database.js';
import type { GradeContext } from './grade-context.js';
import { gradeTsc } from './tsc.js';
import type { Violation } from './violation.js';
import { gradeVitest } from './vitest.js';

export interface GradeOptions {
  context: GradeContext;
  newSha: string;
  /** The files to lint. */
  lintPaths: readonly string[];
  /** Set for tasks with a database: run the migration and PgTyped checks. */
  hasDatabase: boolean;
  /** Run the catalog test on a container of its own. */
  includeIntegration: boolean;
}

/** All graders on the present state of a clone. It overwrites the clone's checks. */
export async function grade(options: GradeOptions) {
  const { context, newSha, lintPaths, hasDatabase, includeIntegration } = options;
  const { cloneDir } = context;
  await copyGraderFiles(cloneDir, newSha);
  // A failing build shows up in the type errors.
  await runCommand('aube', ['--filter', '@freundebuch/shared', 'run', 'build'], {
    cwd: cloneDir,
    env: buildChildEnv(cloneDir),
  });
  const danger = await gradeDanger(context);
  const violations: Violation[] = [
    ...(await gradeBiome(context, lintPaths)),
    ...(await gradeTsc(context)),
    ...(await gradeVitest(context, includeIntegration)),
    ...danger.violations,
    ...(hasDatabase === true ? await gradeDatabase(context) : []),
  ];
  return { violations, warnings: danger.warnings };
}
