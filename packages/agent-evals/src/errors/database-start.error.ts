import { AppError } from '@datenknoten/kit';

/** The Postgres container of a run did not accept connections in time. */
export class DatabaseStartError extends AppError {
  constructor(containerId: string, seconds: number) {
    super(`Postgres container ${containerId} did not get ready within ${seconds} s.`, {
      code: 'DATABASE_START_FAILED',
    });
  }
}
