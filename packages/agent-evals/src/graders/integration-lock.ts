import { createMutex } from '../create-mutex.js';

/** Each integration run starts a PostGIS container, so only one runs at a time. */
export const withIntegrationLock = createMutex();
