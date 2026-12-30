import { join } from 'node:path';
import { runChecked } from '../run-checked.js';
import { runCommand } from '../run-command.js';
import type { GradeContext } from './grade-context.js';
import { parseTypeErrors } from './parse-type-errors.js';

const TSC_WORKSPACES = ['packages/shared', 'apps/backend', 'apps/mcp-server', 'packages/danger'];

/**
 * The checks of each workspace's `type-check` script, one by one, so that a failure in one
 * does not hide the next.
 */
export async function gradeTsc(context: GradeContext) {
  const { cloneDir, env } = context;
  // By location, because one source file can be part of several workspaces.
  const errors = new Map<string, string>();
  async function check(workspace: string, binary: string, args: string[]) {
    const cwd = join(cloneDir, workspace);
    const { exitCode, stdout } = await runCommand(join(cwd, 'node_modules/.bin', binary), args, {
      cwd,
      env,
    });
    const found = parseTypeErrors(stdout, workspace);
    if (exitCode !== 0 && found.length === 0) {
      errors.set(workspace, `tsc|${workspace}|<failed>`);
    }
    for (const { path, position, code } of found) {
      errors.set(`${path}:${position}:${code}`, `tsc|${path}|${code}`);
    }
  }

  for (const workspace of TSC_WORKSPACES) {
    await check(workspace, 'tsc', ['--noEmit', '--pretty', 'false']);
  }
  const frontend = join(cloneDir, 'apps/frontend');
  await runChecked(join(frontend, 'node_modules/.bin/svelte-kit'), ['sync'], {
    cwd: frontend,
    env,
  });
  await check('apps/frontend', 'svelte-check', [
    '--tsconfig',
    './tsconfig.json',
    '--output',
    'machine-verbose',
  ]);
  return [...errors.values()].map(toViolation);
}

function toViolation(key: string) {
  return { grader: 'tsc', key };
}
