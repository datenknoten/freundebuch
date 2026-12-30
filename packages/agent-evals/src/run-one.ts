import { rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { runAgent } from './agent-runner.js';
import { buildChildEnv } from './build-child-env.js';
import { createClone } from './clone.js';
import { buildCondition, type Refs } from './conditions.js';
import { startDatabase } from './database.js';
import { estimateTokens } from './estimate-tokens.js';
import { checkAcceptance } from './graders/acceptance.js';
import { collectChanges } from './graders/collect-changes.js';
import { grade } from './graders/grade.js';
import type { GradeContext } from './graders/grade-context.js';
import { multisetDifference } from './graders/multiset-difference.js';
import type { Violation } from './graders/violation.js';
import type { PlannedRun } from './plan.js';
import { readContext } from './read-context.js';
import { runChecked } from './run-checked.js';
import type { RunRecord } from './run-record.js';
import { parseTranscript } from './transcript.js';

export interface RunOneOptions {
  run: PlannedRun;
  refs: Refs;
  outDir: string;
  model: string;
  thinking: string;
  maxCost: number;
  maxTime: string;
  shouldKeepClone: boolean;
  /** Baseline findings by condition and task, filled by the first run of each pair. */
  baselines: Map<string, Promise<Violation[]>>;
}

const VERIFICATION =
  /aube run check(:ci)?\b|biome (check|lint)|aube type-check|vitest|test:unit|test:integration/;
const BARE_AUBE_CHECK = /\baube check(?!:)\b/;

/** The findings on the untouched start commit; the clone is restored afterwards. */
async function gradeBaseline(context: GradeContext, run: PlannedRun, newSha: string) {
  const { violations } = await grade({
    context,
    newSha,
    lintPaths: ['.'],
    hasDatabase: run.task.needsDatabase,
    includeIntegration: run.task.needsDatabase,
  });
  const { cloneDir, env } = context;
  // Ignored files such as node_modules and .env stay.
  await runChecked('git', ['checkout', '--quiet', 'HEAD', '--', '.'], { cwd: cloneDir, env });
  await runChecked('git', ['clean', '--quiet', '-fd'], { cwd: cloneDir, env });
  return violations;
}

function isMigration(path: string) {
  return path.startsWith('database/migrations/');
}

function hasMigration({ created, modified }: GradeContext['changes']) {
  return [...created, ...modified].some(isMigration) === true;
}

/** Markdown files of the clone that the agent read. */
function findDocsRead(cloneDir: string, readPaths: readonly string[]) {
  const documents = readPaths
    .map((path) => path.split(':')[0] ?? '')
    .filter((path) => path.endsWith('.md') === true)
    .map((path) => (path.startsWith('/') === true ? relative(cloneDir, path) : path));
  return [...new Set(documents)];
}

/** One run from clone to record. */
export async function runOne(options: RunOneOptions) {
  const { run, refs, outDir, model, thinking, maxCost, maxTime, shouldKeepClone } = options;
  const { runId, condition, task, rep } = run;
  const { sha, edits } = await buildCondition(condition, refs);
  const { cloneDir, startSha } = await createClone({ runId, sha, edits, setup: task.setup });
  const database = task.needsDatabase === true ? await startDatabase(cloneDir) : undefined;
  try {
    const env = buildChildEnv(
      cloneDir,
      database === undefined ? {} : { DATABASE_URL: database.databaseUrl },
    );
    const baselineContext = {
      cloneDir,
      startSha,
      env,
      changes: { created: [], modified: [], deleted: [] },
    };
    const contextTokens = estimateTokens(await readContext(cloneDir));
    const key = `${condition}|${task.id}`;
    let baseline = options.baselines.get(key);
    if (baseline === undefined) {
      baseline = gradeBaseline(baselineContext, run, refs.newSha);
      options.baselines.set(key, baseline);
      baseline.catch(() => options.baselines.delete(key));
    }
    const before = await baseline;

    const agent = await runAgent({
      cloneDir,
      sessionDir: join(outDir, 'sessions', runId),
      env,
      prompt: task.prompt,
      model,
      thinking,
      maxCost,
      maxTime,
    });
    const transcript = parseTranscript(agent.events);

    const context = {
      ...baselineContext,
      changes: await collectChanges(cloneDir, startSha, env),
    };
    const isAccepted = await checkAcceptance(context, task);
    const { violations, warnings } = await grade({
      context,
      newSha: refs.newSha,
      lintPaths: [...context.changes.created, ...context.changes.modified],
      hasDatabase: task.needsDatabase,
      includeIntegration: task.needsDatabase === true && hasMigration(context.changes) === true,
    });
    const newViolations = multisetDifference(violations, before);

    const record: RunRecord = {
      runId,
      condition,
      task: task.id,
      rep,
      model: [...transcript.models].sort().join('+'),
      exitCode: agent.exitCode,
      ...(agent.stoppedBy === undefined ? {} : { stoppedBy: agent.stoppedBy }),
      costUsd: transcript.costUsd,
      inputTokens: transcript.inputTokens,
      outputTokens: transcript.outputTokens,
      cacheReadTokens: transcript.cacheReadTokens,
      turns: transcript.turns,
      toolCalls: transcript.toolCalls,
      durationMs: agent.durationMs,
      // A run that hits the cost cap has failed, whatever it left behind.
      acceptancePass: isAccepted === true && agent.stoppedBy !== 'cost',
      newViolations,
      newViolationCount: newViolations.length,
      warnings,
      ranVerification: transcript.bashCommands.some((command) => VERIFICATION.test(command)),
      ranBareAubeCheck: transcript.bashCommands.some((command) => BARE_AUBE_CHECK.test(command)),
      docsRead: findDocsRead(cloneDir, transcript.readPaths),
      contextTokens,
    };
    return record;
  } finally {
    await database?.stop();
    if (shouldKeepClone === false) {
      await rm(cloneDir, { recursive: true, force: true });
    }
  }
}
