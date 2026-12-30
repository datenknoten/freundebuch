import { join } from 'node:path';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { runCommand } from '../run-command.js';
import type { GradeContext } from './grade-context.js';

const ReportSchema = type({
  diagnostics: type({
    category: 'string',
    'location?': { 'path?': 'string' },
  }).array(),
});

/** Lints `paths`: the whole tree for the baseline, the changed files after the run. */
export async function gradeBiome(context: GradeContext, paths: readonly string[]) {
  if (paths.length === 0) {
    return [];
  }
  const { cloneDir, env } = context;
  const { stdout } = await runCommand(
    join(cloneDir, 'node_modules/.bin/biome'),
    ['lint', '--reporter=json', '--max-diagnostics=none', '--no-errors-on-unmatched', ...paths],
    { cwd: cloneDir, env },
  );
  function toViolation({ category, location }: (typeof ReportSchema.infer.diagnostics)[number]) {
    return { grader: 'biome', key: `biome|${category}|${location?.path ?? ''}` };
  }
  return parseJson(ReportSchema, stdout).diagnostics.map(toViolation);
}
