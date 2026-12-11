import type pg from 'pg';
import { getFriendInternalId } from '../../../models/queries/friends.queries.js';

/** True when the friend exists, is not deleted, and belongs to the user. */
export async function friendOwnerExists(
  params: { userExternalId: string; ownerExternalId: string },
  client: pg.Pool | pg.PoolClient,
) {
  const rows = await getFriendInternalId.run(
    { friendExternalId: params.ownerExternalId, userExternalId: params.userExternalId },
    client,
  );
  return rows.length > 0;
}
