import type { GradeContext } from './grade-context.js';
import { withIntegrationLock } from './integration-lock.js';
import { runVitest } from './run-vitest.js';
import type { Violation } from './violation.js';

const UNIT_SUITES = [
  {
    workspace: 'apps/frontend',
    args: ['src/source-conventions.test.ts', 'src/lib/i18n/locales.test.ts'],
  },
  {
    workspace: 'packages/shared',
    args: ['src/index.test.ts', 'src/schema-pairs.test.ts', 'src/response-ids.test.ts'],
  },
  {
    workspace: 'apps/backend',
    args: [
      '--config',
      'vitest.unit.config.ts',
      'tests/sql-conventions.test.ts',
      'tests/sql-tenancy.test.ts',
    ],
  },
];

const INTEGRATION_SUITE = {
  workspace: 'apps/backend',
  args: ['tests/integration/schema-conventions.test.ts'],
};

/** The convention tests; the database catalog test only when `includeIntegration` is set. */
export async function gradeVitest(context: GradeContext, includeIntegration: boolean) {
  const { cloneDir, env } = context;
  async function run({ workspace, args }: { workspace: string; args: string[] }) {
    const { failures } = await runVitest({ cloneDir, workspace, args, env });
    return failures.map(toViolation);
  }
  function toViolation({ file, name }: { file: string; name: string }) {
    return { grader: 'vitest', key: `test|${file}|${name}` };
  }

  const violations: Violation[] = [];
  for (const suite of UNIT_SUITES) {
    violations.push(...(await run(suite)));
  }
  if (includeIntegration === true) {
    violations.push(...(await withIntegrationLock(() => run(INTEGRATION_SUITE))));
  }
  return violations;
}
