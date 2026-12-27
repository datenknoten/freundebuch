import { AppError } from '@datenknoten/kit';

/** A multi-step save failed after earlier steps were already written. */
export class PartialSaveError extends AppError {
  constructor(failedStep: string, savedSteps: readonly string[], cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`${failedStep} failed: ${reason}. Already saved: ${savedSteps.join(', ')}.`, {
      code: 'PARTIAL_SAVE',
      details: { failedStep, savedSteps },
    });
  }
}
