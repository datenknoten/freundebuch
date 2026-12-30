import { rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { FileEdit } from './file-edit.js';

export async function applyEdits(directory: string, edits: readonly FileEdit[]) {
  for (const { path, content } of edits) {
    if (content === undefined) {
      await rm(join(directory, path), { force: true });
    } else {
      await writeFile(join(directory, path), content);
    }
  }
}
