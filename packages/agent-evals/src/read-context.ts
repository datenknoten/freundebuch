import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { runChecked } from './run-checked.js';

/** The text of every AGENTS.md of a clone: the prose that a run can get. */
export async function readContext(cloneDir: string) {
  const output = await runChecked('git', ['ls-files'], { cwd: cloneDir });
  const files = output.split('\n').filter((path) => /(^|\/)AGENTS\.md$/.test(path) === true);
  const texts = await Promise.all(files.map((path) => readFile(join(cloneDir, path), 'utf-8')));
  return texts.join('');
}
