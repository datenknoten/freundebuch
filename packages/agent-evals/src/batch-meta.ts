import { type } from 'arktype';

/** What a batch ran on, in `meta.jsonl` next to the runs; one line per start of the batch. */
export const BatchMetaSchema = type({
  oldRef: 'string',
  oldSha: 'string',
  newRef: 'string',
  newSha: 'string',
  model: 'string',
  thinking: 'string',
  reps: 'number',
  seed: 'number',
  maxCost: 'number',
});

export type BatchMeta = typeof BatchMetaSchema.infer;
