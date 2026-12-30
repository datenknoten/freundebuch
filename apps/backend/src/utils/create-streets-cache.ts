import { type } from 'arktype';
import { AddressCache, type AddressCacheOptions } from './cache.js';

const StreetSchema = type({
  name: 'string',
  'type?': 'string',
});

const StreetArraySchema = type(StreetSchema, '[]');

export type StreetCached = typeof StreetSchema.infer;

function validateStreets(data: unknown) {
  try {
    return StreetArraySchema.assert(data);
  } catch {
    return undefined;
  }
}

export function createStreetsCache(
  dependencies: Pick<AddressCacheOptions<unknown>, 'db' | 'logger'>,
) {
  return new AddressCache<StreetCached[]>({
    ttlHours: 24,
    maxSize: 1000,
    validator: validateStreets,
    db: dependencies.db,
    logger: dependencies.logger.child({ module: 'address-cache' }),
  });
}
