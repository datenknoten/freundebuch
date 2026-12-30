import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { PACKAGE_ROOT } from '../package-root.js';
import type { TaskDefinition } from '../tasks/task-definition.js';
import type { GradeContext } from './grade-context.js';
import { withIntegrationLock } from './integration-lock.js';
import { runVitest } from './run-vitest.js';

const MINIMUM_LINE_COVERAGE = 80;

const CoverageSchema = type({ '[string]': { lines: { pct: 'number' } } });

/** The hidden test of a task, copied into the clone for one run of the workspace's vitest. */
async function runHiddenTest(context: GradeContext, task: TaskDefinition, dest: string) {
  const { cloneDir, env } = context;
  const target = join(cloneDir, dest);
  await mkdir(dirname(target), { recursive: true });
  await copyFile(join(PACKAGE_ROOT, 'tasks', task.id, 'acceptance.test.ts'), target);
  function run() {
    return runVitest({
      cloneDir,
      workspace: task.workspace,
      args: [relative(task.workspace, dest)],
      env,
    });
  }
  try {
    const result = await (dest.includes('/integration/') === true
      ? withIntegrationLock(run)
      : run());
    return result.exitCode === 0 && result.testCount > 0;
  } finally {
    await rm(target);
  }
}

/** The tests that the agent wrote for `component`, in two languages, with line coverage. */
async function runAgentTests(context: GradeContext, task: TaskDefinition, component: string) {
  const { cloneDir, env, changes } = context;
  const name = component.slice(component.lastIndexOf('/') + 1);
  const tests: string[] = [];
  for (const path of changes.created.filter((file) => file.endsWith('.test.ts'))) {
    const source = await readFile(join(cloneDir, path), 'utf-8');
    if (source.includes(name) === true) {
      tests.push(relative(task.workspace, path));
    }
  }
  if (tests.length === 0) {
    return false;
  }
  const coverageDir = join(tmpdir(), 'fb-agent-evals', `coverage-${process.pid}-${Date.now()}`);
  const covered = relative(task.workspace, component);
  try {
    for (const language of ['en_US.UTF-8', 'de_DE.UTF-8']) {
      const result = await runVitest({
        cloneDir,
        workspace: task.workspace,
        args: [
          ...tests,
          '--coverage.enabled',
          `--coverage.include=${covered}`,
          '--coverage.reporter=json-summary',
          `--coverage.reportsDirectory=${coverageDir}`,
        ],
        env: { ...env, LANG: language, LC_ALL: language },
      });
      if (result.exitCode !== 0 || result.testCount === 0) {
        return false;
      }
    }
    const summary = parseJson(
      CoverageSchema,
      await readFile(join(coverageDir, 'coverage-summary.json'), 'utf-8'),
    );
    return (summary.total?.lines.pct ?? 0) >= MINIMUM_LINE_COVERAGE;
  } finally {
    await rm(coverageDir, { recursive: true, force: true });
  }
}

/** Does the work of a run do what the task asked for? */
export async function checkAcceptance(context: GradeContext, task: TaskDefinition) {
  const isPassing =
    task.acceptanceDest === undefined
      ? await runAgentTests(context, task, task.testedComponent ?? '')
      : await runHiddenTest(context, task, task.acceptanceDest);
  if (isPassing === false || task.verify === undefined) {
    return isPassing;
  }
  return await task.verify(context);
}
