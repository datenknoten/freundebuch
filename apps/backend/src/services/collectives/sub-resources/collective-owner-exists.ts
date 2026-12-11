import type pg from 'pg';
import { collectiveExistsForUser } from '../../../models/queries/collectives.queries.js';

/** True when the collective exists, is not deleted, and belongs to the user. */
export async function collectiveOwnerExists(
  params: { userExternalId: string; ownerExternalId: string },
  client: pg.Pool | pg.PoolClient,
) {
  const rows = await collectiveExistsForUser.run(
    { collectiveExternalId: params.ownerExternalId, userExternalId: params.userExternalId },
    client,
  );
  return rows.length > 0;
}
