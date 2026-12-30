import { type } from 'arktype';

/** The options of the `run` command, as yargs hands them over. */
export const RunOptionsSchema = type({
  plan: 'string > 0',
  reps: 'number.integer >= 1',
  model: 'string > 0',
  thinking: 'string > 0',
  maxCost: 'number > 0',
  maxTime: 'string > 0',
  concurrency: 'number.integer >= 1',
  oldRef: 'string > 0',
  newRef: 'string > 0',
  seed: 'number.integer',
  'out?': 'string > 0',
  keepClones: 'boolean',
  'tasks?': 'string > 0',
  'conditions?': 'string > 0',
});

export const ProbeOptionsSchema = type({ model: 'string > 0' });

export const TokensOptionsSchema = type({ oldRef: 'string > 0', newRef: 'string > 0' });

export const ReportOptionsSchema = type({ in: 'string > 0' });
