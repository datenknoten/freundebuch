import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildChildEnv } from './build-child-env.js';
import { UnreadableTranscriptError } from './errors/unreadable-transcript.error.js';
import { runChecked } from './run-checked.js';
import { parseTranscript } from './transcript.js';

/**
 * One tiny omp run that shows whether the harness reads omp's event stream.
 *
 * @throws {UnreadableTranscriptError} when cost or tokens are missing.
 */
export async function probe(model: string) {
  const cwd = await mkdtemp(join(tmpdir(), 'fb-agent-evals-probe-'));
  try {
    const output = await runChecked(
      'omp',
      [
        '-p',
        '--mode',
        'json',
        '--model',
        model,
        '--thinking',
        'off',
        '--no-tools',
        '--no-session',
        '--no-title',
        '--no-skills',
        '--no-rules',
        '--no-extensions',
        '--no-lsp',
        '--max-cost',
        '0.5',
        'Reply with OK',
      ],
      { cwd, env: buildChildEnv(cwd) },
    );
    const transcript = parseTranscript(output);
    if (transcript.outputTokens === 0 || transcript.costUsd === 0) {
      throw new UnreadableTranscriptError('cost or tokens are zero');
    }
    return transcript;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
