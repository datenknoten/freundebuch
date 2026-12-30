import { AppError } from '@datenknoten/kit';

/** The omp event stream has no readable assistant message with cost and tokens. */
export class UnreadableTranscriptError extends AppError {
  constructor(reason: string) {
    super(`Cannot read the omp event stream: ${reason}`, { code: 'UNREADABLE_TRANSCRIPT' });
  }
}
