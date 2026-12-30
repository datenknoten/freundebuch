import type pg from 'pg';
import type { Logger } from 'pino';
import type { Config } from '../config.js';
import { createHouseNumbersCache } from '../utils/create-house-numbers-cache.js';
import { createStreetsCache } from '../utils/create-streets-cache.js';
import { AddressLookupService } from './address-lookup.service.js';
import { NominatimClient } from './external/nominatim.client.js';
import { OverpassClient } from './external/overpass.client.js';
import { PostGISAddressClient } from './external/postgis-address.client.js';

/** The config keys the address lookup reads; the MCP server declares the same keys. */
export type AddressLookupConfig = Pick<
  Config,
  | 'OVERPASS_API_URL'
  | 'OVERPASS_FALLBACK_URL'
  | 'NOMINATIM_CONTACT_EMAIL'
  | 'POSTGIS_ADDRESS_ENABLED'
  | 'POSTGIS_ADDRESS_DACH_ONLY'
>;

export interface AddressLookupServiceFactoryOptions {
  config: AddressLookupConfig;
  logger: Logger;
  pool: pg.Pool;
}

export function createAddressLookupService(options: AddressLookupServiceFactoryOptions) {
  const { config, logger, pool } = options;
  const addressLogger = logger.child({ module: 'address-lookup' });

  return new AddressLookupService({
    logger: addressLogger,
    overpassClient: new OverpassClient({
      primaryUrl: config.OVERPASS_API_URL,
      fallbackUrl: config.OVERPASS_FALLBACK_URL,
      logger: addressLogger,
      streetCache: createStreetsCache({ db: pool, logger }),
      houseNumberCache: createHouseNumbersCache({ db: pool, logger }),
    }),
    nominatimClient: new NominatimClient({
      logger: addressLogger,
      contactEmail: config.NOMINATIM_CONTACT_EMAIL,
    }),
    ...(config.POSTGIS_ADDRESS_ENABLED === true
      ? { postgisClient: new PostGISAddressClient({ db: pool, logger: addressLogger }) }
      : {}),
    isPostgisDachOnly: config.POSTGIS_ADDRESS_DACH_ONLY,
  });
}
