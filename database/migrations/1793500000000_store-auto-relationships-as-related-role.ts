import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Store auto-created relationships the way manual ones are stored.
 *
 * An edge `friend_id → related_friend_id : type` names the role of the
 * related friend: the friend page shows "Mia (Child)" on Anna's page, and the
 * relationship form saves it that way. The collective rules wrote the opposite:
 * adding Mia as a child to a family with Anna as a parent stored
 * Anna → Mia : parent, so Anna's page claimed that Mia is her parent.
 * Migration 1774799536929 had settled on that opposite reading.
 *
 * Every relationship is a pair of edges whose types are each other's inverse,
 * so switching the reading replaces the type of every auto-created edge
 * (`source_membership_id IS NOT NULL`) with its inverse. Symmetric types
 * (inverse = type) are unchanged.
 *
 * Two cases cannot be swapped in place, because of the unique key
 * (friend_id, related_friend_id, relationship_type_id):
 * - A manual edge with the inverse type exists already. It states exactly
 *   what the swapped edge would state, so the auto-created edge is deleted.
 * - Another auto-created edge with the inverse type exists between the same
 *   friends. Swapping both would yield the same two rows, so both stay.
 *
 * `down` applies the same swap again. Deleted duplicates do not come back.
 */
const SWAP_TO_INVERSE = `
  DELETE FROM friends.friend_relationships fr
  USING friends.relationship_types rt
  WHERE fr.source_membership_id IS NOT NULL
    AND rt.id = fr.relationship_type_id
    AND rt.inverse_type_id IS NOT NULL
    AND rt.inverse_type_id <> rt.id
    AND EXISTS (
      SELECT 1 FROM friends.friend_relationships manual
      WHERE manual.friend_id = fr.friend_id
        AND manual.related_friend_id = fr.related_friend_id
        AND manual.relationship_type_id = rt.inverse_type_id
        AND manual.source_membership_id IS NULL
    );

  UPDATE friends.friend_relationships fr
  SET relationship_type_id = rt.inverse_type_id
  FROM friends.relationship_types rt
  WHERE fr.source_membership_id IS NOT NULL
    AND rt.id = fr.relationship_type_id
    AND rt.inverse_type_id IS NOT NULL
    AND rt.inverse_type_id <> rt.id
    AND NOT EXISTS (
      SELECT 1 FROM friends.friend_relationships other
      WHERE other.friend_id = fr.friend_id
        AND other.related_friend_id = fr.related_friend_id
        AND other.relationship_type_id = rt.inverse_type_id
    );
`;

export async function up(pgm: MigrationBuilder) {
  pgm.sql(SWAP_TO_INVERSE);
}

export async function down(pgm: MigrationBuilder) {
  pgm.sql(SWAP_TO_INVERSE);
}
