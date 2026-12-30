import { HttpError } from '@datenknoten/kit';

export class PayloadTooLargeError extends HttpError {
  public readonly statusCode = 413;
}
