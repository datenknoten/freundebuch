import type { MigrationBuilder } from 'node-pg-migrate';

/** `[index, table, column]` of the foreign keys that had no index. */
const FOREIGN_KEY_INDEXES = [
  ['idx_user_self_profile_id', 'auth."user"', 'self_profile_id'],
  ['idx_collective_memberships_role_id', 'collectives.collective_memberships', 'role_id'],
  [
    'idx_collective_relationship_rules_existing_member_role_id',
    'collectives.collective_relationship_rules',
    'existing_member_role_id',
  ],
  [
    'idx_collective_relationship_rules_new_member_role_id',
    'collectives.collective_relationship_rules',
    'new_member_role_id',
  ],
  [
    'idx_collective_relationship_rules_relationship_type_id',
    'collectives.collective_relationship_rules',
    'relationship_type_id',
  ],
  [
    'idx_friend_relationships_relationship_type_id',
    'friends.friend_relationships',
    'relationship_type_id',
  ],
  ['idx_relationship_types_inverse_type_id', 'friends.relationship_types', 'inverse_type_id'],
] as const;

/** Each repeats the index that a unique constraint of the same column already builds. */
const DUPLICATE_INDEXES = [
  ['friends.idx_friend_met_info_friend_id', 'UNIQUE', 'friends.friend_met_info', 'friend_id'],
  ['geodata.idx_addresses_external_id', '', 'geodata.addresses', 'external_id'],
  ['geodata.idx_import_batches_external_id', '', 'geodata.import_batches', 'external_id'],
] as const;

export async function up(pgm: MigrationBuilder) {
  for (const [index, table, column] of FOREIGN_KEY_INDEXES) {
    pgm.sql(`CREATE INDEX ${index} ON ${table} (${column})`);
  }
  for (const [index] of DUPLICATE_INDEXES) {
    pgm.sql(`DROP INDEX ${index}`);
  }
}

export async function down(pgm: MigrationBuilder) {
  for (const [index, unique, table, column] of DUPLICATE_INDEXES) {
    const [, name] = index.split('.');
    pgm.sql(`CREATE ${unique} INDEX ${name} ON ${table} (${column})`);
  }
  for (const [index, table] of FOREIGN_KEY_INDEXES) {
    const [schema] = table.split('.');
    pgm.sql(`DROP INDEX ${schema}.${index}`);
  }
}
