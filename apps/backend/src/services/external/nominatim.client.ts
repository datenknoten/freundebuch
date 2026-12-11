import { type } from 'arktype';
import type { Logger } from 'pino';
import { parseForeignResponse } from '../../utils/parse-foreign-response.js';

// Nominatim sends coordinates as decimal strings.
const NominatimResultsSchema = type({ lat: 'string', lon: 'string' }).array();

export interface NominatimClientOptions {
  logger: Logger;
  contactEmail?: string;
}

/**
 * Nominatim geocoding client for non-DACH countries.
 * Uses the OpenStreetMap Nominatim API with structured queries.
 * Respects the usage policy: max 1 request per second, proper User-Agent.
 *
 * Concurrency-safe: requests are serialized via a promise queue so a burst
 * of concurrent callers does not all fire at once.
 */
export class NominatimClient {
  private readonly minRequestInterval = 1100; // 1.1s to stay safely within 1 req/sec
  private readonly userAgent: string;
  // Promise chain that serializes outgoing requests.
  private requestQueue: Promise<unknown> = Promise.resolve();
  private lastRequestTime = 0;

  private readonly logger: Logger;

  constructor(options: NominatimClientOptions) {
    const { logger, contactEmail } = options;
    const hasContactEmail = contactEmail !== undefined && contactEmail !== '';
    this.logger = logger;
    this.userAgent =
      hasContactEmail === true
        ? `Freundebuch/2.0 (address geocoding; ${contactEmail})`
        : 'Freundebuch/2.0 (address geocoding)';

    if (hasContactEmail === false) {
      logger.warn(
        'NOMINATIM_CONTACT_EMAIL not set — OSM Nominatim usage policy requires identifying contact info. Geocoding may be rate-limited or blocked.',
      );
    }
  }

  /** Resolves to undefined when the address cannot be located. */
  public async geocode(
    countryCode: string,
    city: string,
    postalCode: string,
    street?: string,
    houseNumber?: string,
  ) {
    return this.enqueue(() => this.doGeocode(countryCode, city, postalCode, street, houseNumber));
  }

  /**
   * Serialize work onto the request queue. Each task waits for the previous
   * one to finish AND for the rate-limit window to elapse.
   */
  private enqueue<T>(task: () => Promise<T>) {
    const next = this.runAfter(this.requestQueue, task);
    // Swallow rejections on the chain itself so one failure doesn't poison the queue.
    this.requestQueue = next.catch(() => undefined);
    return next;
  }

  private async runAfter<T>(previous: Promise<unknown>, task: () => Promise<T>) {
    await previous;
    await this.waitForRateLimit();
    try {
      return await task();
    } finally {
      this.lastRequestTime = Date.now();
    }
  }

  private async waitForRateLimit() {
    const elapsed = Date.now() - this.lastRequestTime;
    if (elapsed < this.minRequestInterval) {
      await new Promise((resolve) => setTimeout(resolve, this.minRequestInterval - elapsed));
    }
  }

  private async doGeocode(
    countryCode: string,
    city: string,
    postalCode: string,
    street?: string,
    houseNumber?: string,
  ) {
    const params = new URLSearchParams({
      format: 'json',
      countrycodes: countryCode.toLowerCase(),
      city,
      postalcode: postalCode,
      limit: '1',
    });

    if (street !== undefined && street !== '') {
      const streetValue =
        houseNumber !== undefined && houseNumber !== '' ? `${houseNumber} ${street}` : street;
      params.set('street', streetValue);
    }

    try {
      const url = `https://nominatim.openstreetmap.org/search?${params}`;
      this.logger.debug(
        // No `url`: it embeds the address unredacted.
        { countryCode, city, postalCode, street },
        'Nominatim geocode request',
      );

      const response = await fetch(url, {
        headers: {
          'User-Agent': this.userAgent,
          Accept: 'application/json',
        },
      });

      if (response.ok === false) {
        this.logger.warn(
          { status: response.status, countryCode, city },
          'Nominatim geocode request failed',
        );
        return undefined;
      }

      const results = parseForeignResponse(
        'Nominatim',
        NominatimResultsSchema,
        await response.json(),
      );

      const [result] = results;
      if (result === undefined) {
        this.logger.debug(
          { countryCode, city, postalCode, street },
          'Nominatim returned no results',
        );
        return undefined;
      }

      const latitude = Number.parseFloat(result.lat);
      const longitude = Number.parseFloat(result.lon);

      if (Number.isNaN(latitude) === true || Number.isNaN(longitude) === true) {
        // Not the result itself: its display_name is a friend's home address.
        this.logger.warn('Nominatim returned invalid coordinates');
        return undefined;
      }

      this.logger.debug(
        { countryCode, city, postalCode, street, latitude, longitude },
        'Nominatim geocode succeeded',
      );

      return { latitude, longitude };
    } catch (error) {
      this.logger.warn({ err: error, countryCode, city, postalCode }, 'Nominatim geocode error');
      return undefined;
    }
  }
}
