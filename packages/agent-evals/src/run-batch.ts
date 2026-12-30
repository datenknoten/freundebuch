import { appendFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Logger } from 'pino';
import { assertCleanRepository } from './assert-clean-repository.js';
import type { BatchMeta } from './batch-meta.js';
import { ModelMismatchError } from './errors/model-mismatch.error.js';
import type { PlannedRun } from './plan.js';
import { RUNS_FILE, readRuns } from './read-runs.js';
import { runOne } from './run-one.js';

export interface RunBatchOptions {
  runs: readonly PlannedRun[];
  meta: BatchMeta;
  outDir: string;
  maxTime: string;
  concurrency: number;
  shouldKeepClones: boolean;
  logger: Logger;
}

/**
 * Runs what `runs.jsonl` does not hold yet, `concurrency` at a time, and appends each result.
 * A run that fails in the harness itself is logged and left out, so a restart repeats it.
 *
 * @throws {DirtyRepositoryError} when the repository has uncommitted changes.
 * @throws {ModelMismatchError} when a run answers with another model than the runs before.
 * @returns the number of runs that failed in the harness.
 */
export async function runBatch(options: RunBatchOptions) {
  const { runs, meta, outDir, maxTime, concurrency, shouldKeepClones, logger } = options;
  await assertCleanRepository();
  await mkdir(outDir, { recursive: true });
  await appendFile(join(outDir, 'meta.jsonl'), `${JSON.stringify(meta)}\n`);

  const finished = await readRuns(outDir);
  const done = new Set(finished.map((record) => record.runId));
  const queue = runs.filter((run) => done.has(run.runId) === false);
  logger.info({ planned: runs.length, open: queue.length, outDir }, 'batch starts');

  let model = finished[0]?.model;
  let failureCount = 0;
  let hasMismatch = false;
  const baselines = new Map();

  async function work() {
    for (let run = queue.shift(); run !== undefined; run = queue.shift()) {
      const { runId } = run;
      try {
        const record = await runOne({
          run,
          refs: { oldSha: meta.oldSha, newSha: meta.newSha },
          outDir,
          model: meta.model,
          thinking: meta.thinking,
          maxCost: meta.maxCost,
          maxTime,
          shouldKeepClone: shouldKeepClones,
          baselines,
        });
        model ??= record.model;
        if (record.model !== model) {
          hasMismatch = true;
          queue.length = 0;
          throw new ModelMismatchError(model, record.model);
        }
        await appendFile(join(outDir, RUNS_FILE), `${JSON.stringify(record)}\n`);
        logger.info(
          {
            runId,
            costUsd: record.costUsd,
            acceptancePass: record.acceptancePass,
            newViolations: record.newViolationCount,
          },
          'run finished',
        );
      } catch (error) {
        failureCount += 1;
        logger.error({ runId, err: error }, 'run failed');
        if (hasMismatch === true) {
          throw error;
        }
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, work));
  return failureCount;
}
