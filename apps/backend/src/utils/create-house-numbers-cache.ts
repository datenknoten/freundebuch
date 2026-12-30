import { type } from 'arktype';
import { AddressCache, type AddressCacheOptions } from './cache.js';

const HouseNumberSchema = type({
  number: 'string',
  'street?': 'string',
});

const HouseNumberArraySchema = type(HouseNumberSchema, '[]');

export type HouseNumberCached = typeof HouseNumberSchema.infer;

function validateHouseNumbers(data: unknown) {
  try {
    return HouseNumberArraySchema.assert(data);
  } catch {
    return undefined;
  }
}

export function createHouseNumbersCache(
  dependencies: Pick<AddressCacheOptions<unknown>, 'db' | 'logger'>,
) {
  return new AddressCache<HouseNumberCached[]>({
    ttlHours: 24,
    maxSize: 2000,
    validator: validateHouseNumbers,
    db: dependencies.db,
    logger: dependencies.logger.child({ module: 'address-cache' }),
  });
}
