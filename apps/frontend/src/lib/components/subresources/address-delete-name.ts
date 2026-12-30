import type { AddressResponse } from '$shared';
import type { Translate } from './types.js';

/**
 * An address has no single naming field, so the delete dialog falls back
 * through street, city and finally a generic phrase.
 */
export function addressDeleteName(address: AddressResponse, t: Translate) {
  if (address.streetLine1 !== undefined && address.streetLine1.length > 0) {
    return address.streetLine1;
  }
  if (address.city !== undefined && address.city.length > 0) {
    return address.city;
  }
  return t('subresources.address.thisAddress');
}
