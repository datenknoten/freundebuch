import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createWriteStream } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { finished } from 'node:stream/promises';
import { PACKAGE_ROOT } from './package-root.js';

/**
 * The built-in tools of a run. `task` is out: subagents get no AGENTS.md and their usage is
 * not in the event stream. `eval` and `web_search` are out so that every command is a bash
 * call and no run reads the web.
 */
const TOOLS = 'read,edit,write,bash,grep,glob,todo,wait';

export interface RunAgentOptions {
  cloneDir: string;
  sessionDir: string;
  env: NodeJS.ProcessEnv;
  prompt: string;
  model: string;
  thinking: string;
  maxCost: number;
  maxTime: string;
}

/** omp's exit codes: 0 done, 3 the cost cap, anything else a time, turn or provider failure. */
function stopReason(exitCode: number) {
  if (exitCode === 0) {
    return undefined;
  }
  return exitCode === 3 ? ('cost' as const) : ('error' as const);
}

/** One `omp -p --mode json` run in a clone; the event stream lands in `events.jsonl`. */
export async function runAgent(options: RunAgentOptions) {
  const { cloneDir, sessionDir, env, prompt, model, thinking, maxCost, maxTime } = options;
  await mkdir(sessionDir, { recursive: true });
  const eventsPath = join(sessionDir, 'events.jsonl');
  const events = createWriteStream(eventsPath);
  const errors = createWriteStream(join(sessionDir, 'stderr.log'));
  const startedAt = Date.now();
  const child = spawn(
    'omp',
    [
      '-p',
      '--mode',
      'json',
      '--cwd',
      cloneDir,
      '--model',
      model,
      '--thinking',
      thinking,
      '--tools',
      TOOLS,
      '--approval-mode',
      'yolo',
      '--max-cost',
      String(maxCost),
      '--max-time',
      maxTime,
      '--no-title',
      '--no-skills',
      '--no-rules',
      '--no-extensions',
      '--no-lsp',
      '--session-dir',
      sessionDir,
      '--config',
      join(PACKAGE_ROOT, 'omp-overlay.yml'),
      prompt,
    ],
    { cwd: cloneDir, env, stdio: ['ignore', 'pipe', 'pipe'] },
  );
  child.stderr.pipe(errors);
  const lines = createInterface({ input: child.stdout });
  lines.on('line', (line) => {
    // Each update repeats the whole message so far; `message_end` has it once.
    if (line.startsWith('{"type":"message_update"') === false) {
      events.write(`${line}\n`);
    }
  });
  const [[code]] = await Promise.all([once(child, 'close'), once(lines, 'close')]);
  events.end();
  await finished(events);
  const exitCode = typeof code === 'number' ? code : 1;

  return {
    exitCode,
    stoppedBy: stopReason(exitCode),
    durationMs: Date.now() - startedAt,
    events: await readFile(eventsPath, 'utf-8'),
  };
}
