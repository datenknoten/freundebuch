import { AppError } from '@datenknoten/kit';

/** Runs of one batch used different models, so they are not comparable. */
export class ModelMismatchError extends AppError {
  constructor(expected: string, actual: string) {
    super(`This batch runs on ${expected}, but a run answered with ${actual}.`, {
      code: 'MODEL_MISMATCH',
    });
  }
}
