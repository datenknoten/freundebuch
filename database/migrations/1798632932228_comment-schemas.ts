import type { MigrationBuilder } from 'node-pg-migrate';

const SCHEMA_COMMENTS = [
  ['friends', 'Friend management (friends, sub-resources, relationships, circles)'],
  ['encounters', 'Encounter tracking (encounters, encounter participants)'],
  [
    'collectives',
    'Collective management (collective types, roles, collectives, memberships, sub-resources)',
  ],
  ['system', 'Operational data of the application (address cache, notification channels)'],
] as const;

export async function up(pgm: MigrationBuilder) {
  for (const [schema, comment] of SCHEMA_COMMENTS) {
    pgm.sql(`COMMENT ON SCHEMA ${schema} IS '${comment}'`);
  }
}

export async function down(pgm: MigrationBuilder) {
  for (const [schema] of SCHEMA_COMMENTS) {
    pgm.sql(`COMMENT ON SCHEMA ${schema} IS NULL`);
  }
}
