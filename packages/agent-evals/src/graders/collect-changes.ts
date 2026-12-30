import { runChecked } from '../run-checked.js';

/** What changed since the start commit, committed or not, including untracked files. */
export async function collectChanges(cloneDir: string, startSha: string, env: NodeJS.ProcessEnv) {
  function git(...args: string[]) {
    return runChecked('git', args, { cwd: cloneDir, env });
  }
  const diff = await git('diff', '--name-status', '--no-renames', '-z', startSha);
  const untracked = await git('ls-files', '--others', '--exclude-standard', '-z');
  const changes = { created: [] as string[], modified: [] as string[], deleted: [] as string[] };
  const fields = diff.split('\0');
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const status = fields[index];
    const path = fields[index + 1] ?? '';
    if (status === 'A') {
      changes.created.push(path);
    } else if (status === 'D') {
      changes.deleted.push(path);
    } else {
      changes.modified.push(path);
    }
  }
  changes.created.push(...untracked.split('\0').filter((path) => path !== ''));
  return changes;
}
