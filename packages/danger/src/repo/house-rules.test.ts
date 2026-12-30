import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { findHouseRuleViolations, type HouseRule } from './house-rules';

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const SKIPPED = /\.d\.ts$|\.queries\.ts$|\/editor\/inline-preview\//;

/** G13 does not apply to these files; each needs its exports in one module. */
const SHARED_STATE_MODULES: Record<string, string> = {
  'apps/frontend/src/lib/app-context.ts': 'set, get and map share the private context key',
  'apps/frontend/src/lib/instance-probe.ts': 'reset clears the module state of probeInstance',
};

interface Case {
  rule: HouseRule;
  path: string;
  bad: string;
  good: string;
}

const CASES: Case[] = [
  {
    rule: 'G13',
    path: 'apps/backend/src/utils/pair.ts',
    bad: 'export function first() {}\nexport function second() {}',
    good: 'export function first() {}\nexport const SECOND = 2;\nfunction helper() {}',
  },
  {
    rule: 'G12',
    path: 'apps/backend/src/services/index.ts',
    bad: "export * from './users.service.js';",
    good: '',
  },
  {
    rule: 'M5',
    path: 'apps/frontend/src/lib/Panel.svelte',
    bad: '<script lang="ts">\n  let open = $state(false);\n</script>',
    good: '<script lang="ts">\n  let isOpen = $state(false);\n  let { open = false } = $props();\n  const count = $state(0);\n</script>',
  },
  {
    rule: 'M5',
    path: 'apps/backend/src/utils/check.ts',
    bad: 'const match = a === b || !c;',
    good: 'const isMatch = a === b;\nconst value = a ?? b;\nconst label = x && y.name;',
  },
  {
    rule: 'M5',
    path: 'apps/frontend/src/routes/+layout.ts',
    bad: 'let open = true;',
    good: 'export const ssr = false;\nexport const prerender = true;',
  },
  {
    rule: 'M15',
    path: 'apps/backend/src/utils/lookup.ts',
    bad: 'export function findUser() { if (x === 1) { return null; } return x; }',
    good: 'export function findUser() { return rows.map(function toNull() { return null; }); }\nfunction parse() { return null; }',
  },
  {
    rule: 'M15',
    path: 'apps/backend/src/utils/shape.ts',
    bad: 'interface A { nickname?: string | undefined }',
    good: 'interface A { nickname?: string; run(value: string | undefined): void }',
  },
  {
    rule: 'E5',
    path: 'apps/backend/src/utils/log.ts',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: source text under test
    bad: 'this.logger.info(`Deleted ${id}`);',
    // biome-ignore lint/suspicious/noTemplateCurlyInString: source text under test
    good: "this.logger.info({ id }, 'Deleted');\nthrow new Error(`Missing ${id}`);",
  },
  {
    rule: 'S6',
    path: 'apps/backend/src/utils/note.ts',
    bad: 'const a = 1; // TODO: remove',
    good: "const a = 'TODO list'; // the todo list",
  },
  {
    rule: 'P2',
    path: 'apps/backend/tests/x.test.ts',
    bad: "describe('x', () => {});",
    good: "import { describe, it } from 'vitest';\ndescribe('x', () => { it.each([1])('y', () => {}); });",
  },
];

function sourceFiles() {
  const listed = execFileSync(
    'git',
    [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      'apps/*/src/*',
      'apps/*/tests/*',
      'packages/*/src/*',
    ],
    { cwd: REPO_ROOT, encoding: 'utf-8' },
  );
  return listed
    .split('\n')
    .filter(
      (path) =>
        /\.(ts|svelte)$/.test(path) === true &&
        SKIPPED.test(path) === false &&
        existsSync(`${REPO_ROOT}${path}`) === true,
    );
}

function violationsOfFile(path: string) {
  const source = readFileSync(`${REPO_ROOT}${path}`, 'utf-8');
  return findHouseRuleViolations(path, source).map((violation) => ({ ...violation, path }));
}

describe('findHouseRuleViolations', () => {
  it.each(CASES)('reports $rule in $path', ({ rule, path, bad }) => {
    expect(findHouseRuleViolations(path, bad).map((violation) => violation.rule)).toContain(rule);
  });

  it.each(CASES)('accepts the fixed form of $rule in $path', ({ rule, path, good }) => {
    const fixedPath = rule === 'G12' ? 'apps/backend/src/index.ts' : path;

    expect(findHouseRuleViolations(fixedPath, good)).toEqual([]);
  });

  it('counts lines from the start of a Svelte file', () => {
    const source = '<p>x</p>\n<script lang="ts">\n  let open = true;\n</script>';

    expect(findHouseRuleViolations('apps/frontend/src/A.svelte', source)[0]?.line).toBe(3);
  });

  it('counts lines after a script tag with a > inside an attribute', () => {
    const source =
      '<script\n  lang="ts"\n  generics="T extends Record<string, unknown>"\n>\n  let open = true;\n</script>';

    expect(findHouseRuleViolations('apps/frontend/src/A.svelte', source)[0]?.line).toBe(5);
  });
});

describe('the repository', () => {
  const violations = sourceFiles().flatMap(violationsOfFile);

  it('keeps the house review rules', () => {
    const messages = violations
      .filter(
        (violation) =>
          violation.rule !== 'G13' || Object.hasOwn(SHARED_STATE_MODULES, violation.path) === false,
      )
      .map((violation) => `${violation.rule} ${violation.message}`);

    expect(messages).toEqual([]);
  });

  it.each(Object.keys(SHARED_STATE_MODULES))('still needs the G13 exemption of %s', (path) => {
    expect(violations.filter((violation) => violation.path === path)).toEqual(
      expect.arrayContaining([expect.objectContaining({ rule: 'G13' })]),
    );
  });
});
