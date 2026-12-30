import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseJson } from '@datenknoten/kit/schema';
import { RunRecordSchema } from './run-record.js';

export const RUNS_FILE = 'runs.jsonl';

function readEmptyWhenMissing(error: unknown) {
  if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
    return '';
  }
  throw error;
}

/** The finished runs of a results folder; none when it has no `runs.jsonl` yet. */
export async function readRuns(outDir: string) {
  const content = await readFile(join(outDir, RUNS_FILE), 'utf-8').catch(readEmptyWhenMissing);
  return content
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => parseJson(RunRecordSchema, line));
}
