import { DANGER_RULES } from '../../../danger/src/index.js';
import { createMutex } from '../create-mutex.js';
import { runChecked } from '../run-checked.js';
import { runCommand } from '../run-command.js';
import type { GradeContext } from './grade-context.js';
import type { Violation } from './violation.js';

/** They need a merge request: the coverage report and the CLA of its authors. */
const SKIPPED_RULES = ['coverage', 'claSignatures'];

/** The rules read globals and the working directory, so one clone is graded at a time. */
const withDangerLock = createMutex();

const SHA = /\b[0-9a-f]{7,40}\b/g;

async function readAdded(context: GradeContext, path: string) {
  const { cloneDir, startSha, env, changes } = context;
  // An untracked file has no diff against a commit, so compare it with an empty one.
  const args =
    changes.created.includes(path) === true
      ? ['diff', '--no-index', '--', '/dev/null', path]
      : ['diff', startSha, '--', path];
  const { stdout: diff } = await runCommand('git', args, { cwd: cloneDir, env });
  return diff
    .split('\n')
    .filter((line) => line.startsWith('+') === true && line.startsWith('+++') === false)
    .join('\n');
}

async function readCommits({ cloneDir, startSha, env }: GradeContext) {
  const log = await runChecked('git', ['log', '--format=%B%x00', `${startSha}..HEAD`], {
    cwd: cloneDir,
    env,
  });
  return log
    .split('\0')
    .map((message) => ({ message: message.trim() }))
    .filter(({ message }) => message !== '');
}

/** Runs the repository's Danger rules on the changes of a run, as if they were a merge request. */
export async function gradeDanger(context: GradeContext) {
  const { cloneDir, changes } = context;
  const commits = await readCommits(context);
  const violations: Violation[] = [];
  const warnings: string[] = [];

  async function diffForFile(path: string) {
    return { added: await readAdded(context, path) };
  }
  function fail(text: string) {
    violations.push({ grader: 'danger', key: `danger|${text.replace(SHA, '<sha>')}` });
  }
  function warn(text: string) {
    warnings.push(text);
  }
  function ignore() {
    return undefined;
  }

  async function runRules() {
    const previousDirectory = process.cwd();
    process.chdir(cloneDir);
    Object.assign(globalThis, {
      danger: {
        git: {
          created_files: changes.created,
          modified_files: changes.modified,
          deleted_files: changes.deleted,
          commits,
          diffForFile,
        },
      },
      fail,
      warn,
      message: ignore,
      markdown: ignore,
    });
    try {
      for (const rule of DANGER_RULES) {
        if (SKIPPED_RULES.includes(rule.name) === false) {
          await rule();
        }
      }
    } finally {
      process.chdir(previousDirectory);
    }
  }
  await withDangerLock(runRules);

  return { violations, warnings };
}
