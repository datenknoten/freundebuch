import { posix } from 'node:path';
import { parseJson } from '@datenknoten/kit/schema';
import { type } from 'arktype';

const SvelteCheckSchema = type({
  type: "'ERROR' | 'WARNING'",
  filename: 'string',
  'code?': 'string | number',
  start: { line: 'number', character: 'number' },
});

const TSC_ERROR = /^(.+?)\((\d+,\d+)\): error (TS\d+):/;
const SVELTE_CHECK_LINE = /^\d+ (\{.*\})$/;

/**
 * Reads the errors of `tsc` and of `svelte-check --output machine-verbose`. Paths are
 * relative to the repository; `position` tells two errors of one file apart.
 */
export function parseTypeErrors(output: string, workspace: string) {
  const errors: { path: string; position: string; code: string }[] = [];
  function add(path: string, position: string, code: string) {
    // A workspace that compiles another's sources names them with `..`.
    errors.push({ path: posix.join(workspace, path), position, code });
  }
  for (const line of output.split('\n')) {
    const tsc = TSC_ERROR.exec(line);
    if (tsc !== null) {
      add(tsc[1] ?? '', tsc[2] ?? '', tsc[3] ?? '');
      continue;
    }
    const json = SVELTE_CHECK_LINE.exec(line)?.[1];
    if (json === undefined) {
      continue;
    }
    const diagnostic = parseJson(SvelteCheckSchema, json);
    if (diagnostic.type === 'ERROR') {
      const { line: row, character } = diagnostic.start;
      add(diagnostic.filename, `${row},${character}`, String(diagnostic.code ?? ''));
    }
  }
  return errors;
}
