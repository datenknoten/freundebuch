import { mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyEdits } from './apply-edits.js';
import { buildChildEnv } from './build-child-env.js';
import type { FileEdit } from './file-edit.js';
import { REPO_ROOT } from './repo-root.js';
import { runChecked } from './run-checked.js';

export interface CreateCloneOptions {
  runId: string;
  sha: string;
  edits: readonly FileEdit[];
  /** The task's own preparation, after the condition's edits. */
  setup?: (cloneDir: string) => Promise<void>;
}

/**
 * A fresh checkout of one commit in the temp folder: installed, prepared and committed. It has
 * no git hooks, no remote, its own git config and no enclosing AGENTS.md.
 */
export async function createClone(options: CreateCloneOptions) {
  const { runId, sha, edits, setup } = options;
  const cloneDir = join(tmpdir(), 'fb-agent-evals', runId);
  await rm(cloneDir, { recursive: true, force: true });
  await mkdir(cloneDir, { recursive: true });
  const env = buildChildEnv(cloneDir);
  function git(...args: string[]) {
    return runChecked('git', args, { cwd: cloneDir, env });
  }

  await runChecked('git', ['clone', '--shared', '--quiet', REPO_ROOT, cloneDir], {
    cwd: REPO_ROOT,
  });
  await git('checkout', '--quiet', '--detach', sha);
  // Other refs would show an agent the conventions of the other condition.
  await git('remote', 'remove', 'origin');
  const branches = await git(
    'for-each-ref',
    '--format=%(refname:short)',
    'refs/heads',
    'refs/tags',
  );
  for (const branch of branches.split('\n').filter((name) => name !== '')) {
    await git('update-ref', '-d', `refs/heads/${branch}`);
  }
  await git('switch', '--quiet', '--create', 'eval');
  await git('config', 'user.name', 'agent-evals');
  await git('config', 'user.email', 'agent-evals@localhost');
  await git('config', 'commit.gpgsign', 'false');

  // The install runs on the unedited tree, which the lockfile matches.
  await runChecked('aube', ['ci'], { cwd: cloneDir, env });
  await runChecked('aube', ['--filter', '@freundebuch/shared', 'run', 'build'], {
    cwd: cloneDir,
    env,
  });
  // The install registers hk hooks; a run has none.
  await git('config', 'core.hooksPath', '/dev/null');

  await applyEdits(cloneDir, edits);
  await rm(join(cloneDir, 'packages/agent-evals'), { recursive: true, force: true });
  await setup?.(cloneDir);
  await git('add', '--all');
  await git(
    'commit',
    '--quiet',
    '--no-verify',
    '--allow-empty',
    '-m',
    'chore(dx): Prepare eval run',
  );
  const startSha = (await git('rev-parse', 'HEAD')).trim();

  return { cloneDir, startSha };
}
