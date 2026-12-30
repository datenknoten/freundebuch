import { type } from 'arktype';

/** One line of `runs.jsonl`. */
export const RunRecordSchema = type({
  runId: 'string',
  condition: 'string',
  task: 'string',
  rep: 'number',
  model: 'string',
  exitCode: 'number',
  'stoppedBy?': "'cost' | 'error'",
  costUsd: 'number',
  inputTokens: 'number',
  outputTokens: 'number',
  cacheReadTokens: 'number',
  turns: 'number',
  toolCalls: 'number',
  durationMs: 'number',
  acceptancePass: 'boolean',
  newViolations: type({ grader: 'string', key: 'string' }).array(),
  newViolationCount: 'number',
  warnings: 'string[]',
  ranVerification: 'boolean',
  ranBareAubeCheck: 'boolean',
  docsRead: 'string[]',
  contextTokens: 'number',
});

export type RunRecord = typeof RunRecordSchema.infer;
