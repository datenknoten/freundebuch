import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { runCommand } from '../run-command.js';

const ReportSchema = type({
  testResults: type({
    name: 'string',
    status: 'string',
    assertionResults: type({ fullName: 'string', status: 'string' }).array(),
  }).array(),
});

export interface RunVitestOptions {
  cloneDir: string;
  workspace: string;
  args: readonly string[];
  env: NodeJS.ProcessEnv;
}

/**
 * Runs the vitest of one workspace and lists the failed tests. A file that cannot load has one
 * failure `<load>`; a vitest that writes no report has one failure `<crash>`.
 */
export async function runVitest(options: RunVitestOptions) {
  const { cloneDir, workspace, args, env } = options;
  const cwd = join(cloneDir, workspace);
  const reportDir = await mkdtemp(join(tmpdir(), 'vitest-report-'));
  const outputFile = join(reportDir, 'report.json');
  try {
    const { exitCode, stdout, stderr } = await runCommand(
      join(cwd, 'node_modules/.bin/vitest'),
      ['run', ...args, '--reporter=json', `--outputFile=${outputFile}`],
      { cwd, env },
    );
    const report = await readFile(outputFile, 'utf-8').catch(() => undefined);
    if (report === undefined) {
      const failures = [{ file: workspace, name: '<crash>' }];
      return { exitCode, failures, testCount: 0, output: `${stdout}${stderr}` };
    }
    const { testResults } = parseJson(ReportSchema, report);
    function findFailures(result: (typeof testResults)[number]) {
      const file = relative(cloneDir, result.name);
      const failed = result.assertionResults
        .filter((assertion) => assertion.status === 'failed')
        .map((assertion) => ({ file, name: assertion.fullName }));
      if (failed.length === 0 && result.status === 'failed') {
        return [{ file, name: '<load>' }];
      }
      return failed;
    }
    const failures = testResults.flatMap(findFailures);
    const testCount = testResults.flatMap((result) => result.assertionResults).length;
    return { exitCode, failures, testCount, output: `${stdout}${stderr}` };
  } finally {
    await rm(reportDir, { recursive: true, force: true });
  }
}
