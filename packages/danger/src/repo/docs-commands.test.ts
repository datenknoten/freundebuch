/**
 * Every `aube` and `mise run` command in the documentation exists. Stale commands cost an agent
 * or a contributor a failed run each.
 */
import { readFileSync } from 'node:fs';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';
import { describe, expect, it } from 'vitest';
import { documentationFiles } from './documentation-files';
import { REPO_ROOT } from './repo-root';
import { trackedFiles } from './tracked-files';

const AUBE_BUILTINS: Record<string, true> = {
  install: true,
  ci: true,
  add: true,
  remove: true,
  update: true,
  exec: true,
  dlx: true,
  run: true,
  test: true,
  audit: true,
  outdated: true,
  why: true,
  store: true,
  init: true,
  link: true,
  unlink: true,
  publish: true,
  pack: true,
  help: true,
};
const BARE_CHECK =
  "bare `aube check` is aube's dependency verifier; write `aube run check` or `aube run check:ci`";
/** The one place that writes the bare command: it warns against it, so nobody is told to run it. */
const BARE_CHECK_WARNING = "Bare `aube check` is aube's dependency verifier";

const ManifestSchema = type({ name: 'string', 'scripts?': 'Record<string, string>' });

function readScripts(path: string) {
  const manifest = parseJson(ManifestSchema, readFileSync(`${REPO_ROOT}${path}`, 'utf-8'));
  return [manifest.name, manifest.scripts ?? {}] as const;
}

const [, ROOT_SCRIPTS] = readScripts('package.json');
const WORKSPACE_SCRIPTS = new Map(
  trackedFiles('apps/*/package.json', 'packages/*/package.json').map(readScripts),
);
const MISE_TASKS = new Set(
  [...readFileSync(`${REPO_ROOT}mise.toml`, 'utf-8').matchAll(/^\[tasks\."?([^"\]]+)"?\]/gm)].map(
    (match) => match[1],
  ),
);

/** Code spans and fenced code lines, the places where a document writes a command. */
function codeOf(markdown: string) {
  const code: string[] = [];
  let isInFence = false;
  for (const line of markdown.split('\n')) {
    if (line.trimStart().startsWith('```') === true) {
      isInFence = isInFence === false;
      continue;
    }
    if (isInFence === true) {
      code.push(line.replace(/(^|\s)#\s.*$/, ''));
      continue;
    }
    code.push(...[...line.matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? ''));
  }
  return code.flatMap((line) => line.split(/&&|\|\||[;|]/));
}

function hasScript(script: string, filter: string | undefined, isRecursive: boolean) {
  if (filter !== undefined) {
    return WORKSPACE_SCRIPTS.get(filter)?.[script] !== undefined;
  }
  if (isRecursive === true) {
    return [...WORKSPACE_SCRIPTS.values()].some((scripts) => scripts[script] !== undefined);
  }
  return ROOT_SCRIPTS[script] !== undefined;
}

/** The problem of one `aube …` invocation, or undefined when the command exists. */
function findAubeProblem(args: string[]) {
  let filter: string | undefined;
  let isRecursive = false;
  let isRun = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index] ?? '';
    if (argument === '--filter') {
      index += 1;
      filter = args[index]?.replace(/^['"]|['"]$/g, '');
      continue;
    }
    if (argument === '-r' || argument === '--recursive') {
      isRecursive = true;
      continue;
    }
    if (argument.startsWith('-') === true) {
      continue;
    }
    if (argument === 'run' && isRun === false) {
      isRun = true;
      continue;
    }
    if (argument.startsWith('<') === true || filter?.startsWith('<') === true) {
      return undefined;
    }
    if (argument === 'check' && isRun === false && filter === undefined) {
      return BARE_CHECK;
    }
    if (isRun === false && AUBE_BUILTINS[argument] === true) {
      return undefined;
    }
    return hasScript(argument, filter, isRecursive) === true
      ? undefined
      : `\`aube ${args.join(' ')}\`: no script \`${argument}\``;
  }
  return undefined;
}

function findProblem(command: string) {
  const tokens = command
    .trim()
    .replace(/^\$\s+/, '')
    .split(/\s+/)
    .filter((token) => /^[A-Z_]+=/.test(token) === false);
  if (tokens[0] === 'aube') {
    return findAubeProblem(tokens.slice(1));
  }
  const [program, verb, task] = tokens;
  if (program !== 'mise' || verb !== 'run' || task === undefined || task.startsWith('<') === true) {
    return undefined;
  }
  return MISE_TASKS.has(task) === true ? undefined : `\`mise run ${task}\`: no such task`;
}

function problemsOf(path: string) {
  return codeOf(readFileSync(`${REPO_ROOT}${path}`, 'utf-8').replace(BARE_CHECK_WARNING, ''))
    .map(findProblem)
    .filter((problem) => problem !== undefined)
    .map((problem) => `${path}: ${problem}`);
}

describe('findProblem', () => {
  it.each(['aube check', 'aube run nope', 'aube --filter @freundebuch/shared dev'])(
    'reports %s',
    (command) => {
      expect(findProblem(command)).toBeDefined();
    },
  );

  it.each([
    'aube run check:ci',
    'aube ci',
    'aube --filter @freundebuch/shared run build',
    'aube run --recursive --if-present test:integration',
    'aube --filter <pkg> run <script>',
    'mise run db:psql',
  ])('accepts %s', (command) => {
    expect(findProblem(command)).toBeUndefined();
  });
});

describe('the documentation', () => {
  it('names only commands that exist', () => {
    expect(documentationFiles().flatMap(problemsOf)).toEqual([]);
  });

  it('still warns against bare aube check where the check allows the warning', () => {
    expect(readFileSync(`${REPO_ROOT}AGENTS.md`, 'utf-8')).toContain(BARE_CHECK_WARNING);
  });
});
