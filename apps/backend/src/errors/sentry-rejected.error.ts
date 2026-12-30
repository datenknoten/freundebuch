import { HttpError } from '@datenknoten/kit';

/** Sentry refused a tunnelled envelope; the status tells the browser SDK whether to back off. */
export class SentryRejectedError extends HttpError {
  public readonly statusCode: number;

  public constructor(statusCode: number) {
    super('Sentry rejected the envelope');
    this.statusCode = statusCode;
  }
}
