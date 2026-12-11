import { ExternalServiceError } from './external-service.error.js';

export class NotificationDeliveryError extends ExternalServiceError {
  /**
   * Raw upstream response body for code that handles the error;
   * non-enumerable so serializers never ship it.
   */
  declare public readonly detail?: string;

  constructor(platform: string, detail?: string, originalStatus?: number) {
    // The client-facing message stays generic: a third-party response body is
    // untrusted input and must not be echoed back through the API.
    super(platform, `Failed to deliver ${platform} notification`, originalStatus);
    if (detail !== undefined) {
      // Pino's `err` serializer and Sentry's extra data copy enumerable
      // properties; an upstream body can echo the webhook URL or bot token.
      Object.defineProperty(this, 'detail', { value: detail, enumerable: false, writable: false });
    }
  }
}
