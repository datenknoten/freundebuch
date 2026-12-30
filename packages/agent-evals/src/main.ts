import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { exitWith, rejectUsage } from '@datenknoten/kit/cli';
import { createRootLogger } from '@datenknoten/kit/logger';
import { parseJson, parseWith } from '@datenknoten/kit/schema';
import pino from 'pino';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';
import { BatchMetaSchema } from './batch-meta.js';
import { CONDITIONS } from './conditions.js';
import { countContextTokens } from './count-context-tokens.js';
import {
  ProbeOptionsSchema,
  ReportOptionsSchema,
  RunOptionsSchema,
  TokensOptionsSchema,
} from './options.js';
import { PACKAGE_ROOT } from './package-root.js';
import { buildPlan, PLAN_KINDS } from './plan.js';
import { probe } from './probe.js';
import { readRuns } from './read-runs.js';
import { renderReport } from './report.js';
import { resolveCommit } from './resolve-commit.js';
import { runBatch } from './run-batch.js';
import { selectFrom } from './select-from.js';
import { TASKS } from './tasks/all-tasks.js';

const DEFAULT_OLD_REF = 'build/adopt-house-ci';

function print(text: string) {
  process.stdout.write(`${text}\n`);
}

async function runProbe(argv: unknown) {
  const { model } = parseWith(ProbeOptionsSchema, argv);
  const transcript = await probe(model);
  print(`event types: ${[...transcript.eventTypes].join(', ')}`);
  print(`model: ${[...transcript.models].join(', ')}`);
  print(
    `cost path: message_end.message.usage.cost.total = ${transcript.costUsd} USD (${transcript.inputTokens} input, ${transcript.outputTokens} output, ${transcript.cacheReadTokens} cache read, ${transcript.cacheWriteTokens} cache write tokens)`,
  );
}

async function runTokens(argv: unknown) {
  const { oldRef, newRef } = parseWith(TokensOptionsSchema, argv);
  for (const ref of [oldRef, newRef]) {
    const rows = await countContextTokens(await resolveCommit(ref));
    print(`${ref}: ${rows.reduce((sum, row) => sum + row.tokens, 0)} tokens`);
    for (const { part, tokens } of rows) {
      print(`  ${String(tokens).padStart(6)}  ${part}`);
    }
  }
}

async function run(argv: unknown) {
  const options = parseWith(RunOptionsSchema, argv);
  const taskIds = TASKS.map(({ id }) => id);
  const selected =
    options.tasks === undefined ? taskIds : selectFrom(options.tasks, taskIds, 'task');
  const tasks = TASKS.filter((task) => selected.includes(task.id));
  const conditions =
    options.conditions === undefined
      ? CONDITIONS
      : selectFrom(options.conditions, CONDITIONS, 'condition');
  const runs = buildPlan({
    kinds: selectFrom(options.plan, PLAN_KINDS, 'plan'),
    tasks,
    reps: options.reps,
    seed: options.seed,
  }).filter((planned) => conditions.includes(planned.condition));
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = resolve(PACKAGE_ROOT, options.out ?? join('results', timestamp));
  const failureCount = await runBatch({
    runs,
    outDir,
    meta: {
      oldRef: options.oldRef,
      oldSha: await resolveCommit(options.oldRef),
      newRef: options.newRef,
      newSha: await resolveCommit(options.newRef),
      model: options.model,
      thinking: options.thinking,
      reps: options.reps,
      seed: options.seed,
      maxCost: options.maxCost,
    },
    maxTime: options.maxTime,
    concurrency: options.concurrency,
    shouldKeepClones: options.keepClones,
    logger: createRootLogger({ LOG_LEVEL: 'info' }, { destination: pino.destination(2) }),
  });
  print(outDir);
  if (failureCount > 0) {
    process.exitCode = 1;
  }
}

async function report(argv: unknown) {
  const { in: input } = parseWith(ReportOptionsSchema, argv);
  const directory = resolve(PACKAGE_ROOT, input);
  const lines = (await readFile(join(directory, 'meta.jsonl'), 'utf-8')).trim().split('\n');
  const meta = parseJson(BatchMetaSchema, lines.at(-1) ?? '');
  const path = join(directory, 'report.md');
  await writeFile(path, renderReport(await readRuns(directory), meta));
  print(path);
}

await yargs(hideBin(process.argv))
  .scriptName('eval')
  .command(
    'probe',
    'Check that the event stream of omp carries cost and tokens',
    (command) => command.option('model', { type: 'string', default: 'haiku' }),
    runProbe,
  )
  .command(
    'tokens',
    'Estimated context tokens of the AGENTS.md files',
    (command) =>
      command
        .option('old-ref', { type: 'string', default: DEFAULT_OLD_REF })
        .option('new-ref', { type: 'string', default: 'HEAD' }),
    runTokens,
  )
  .command(
    'run',
    'Run the eval; finished runs of --out are skipped',
    (command) =>
      command
        .option('plan', { type: 'string', default: 'core,loo' })
        .option('reps', { type: 'number', default: 3 })
        .option('model', { type: 'string', default: 'sonnet' })
        .option('thinking', { type: 'string', default: 'medium' })
        .option('max-cost', { type: 'number', default: 3 })
        .option('max-time', { type: 'string', default: '30m' })
        .option('concurrency', { type: 'number', default: 3 })
        .option('old-ref', { type: 'string', default: DEFAULT_OLD_REF })
        .option('new-ref', { type: 'string', default: 'HEAD' })
        .option('seed', { type: 'number', default: 1 })
        .option('out', { type: 'string', describe: 'Results folder, relative to the package' })
        .option('keep-clones', { type: 'boolean', default: false })
        .option('tasks', { type: 'string', describe: 'Only these tasks, comma-separated' })
        .option('conditions', { type: 'string', describe: 'Only these conditions' }),
    run,
  )
  .command(
    'report',
    'Write report.md of a results folder',
    (command) => command.option('in', { type: 'string', demandOption: true }),
    report,
  )
  .demandCommand(1)
  .strict()
  .fail(rejectUsage)
  .parseAsync()
  .catch(exitWith);
