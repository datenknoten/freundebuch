import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Every table records when a row was created, and every table that the app or
 * the CardDAV server updates records when it changed. Existing rows take the
 * best known time instead of the time of this migration.
 */

/** `[table, column whose value becomes created_at]`; relationship types have none. */
const CREATED_AT = [
  ['friends.friend_changes_pruned', 'updated_at'],
  ['friends.relationship_types', null],
  ['friends.search_history', 'searched_at'],
] as const;

/** `[table, trigger name]`; updated_at starts at created_at. */
const UPDATED_AT = [
  ['auth.app_passwords', 'update_app_passwords_updated_at'],
  ['friends.friend_circles', 'update_friend_circles_updated_at'],
  ['friends.friend_relationships', 'update_friend_relationships_updated_at'],
  ['friends.search_history', 'update_search_history_updated_at'],
] as const;

function addTimestamp(pgm: MigrationBuilder, table: string, column: string) {
  pgm.sql(
    `ALTER TABLE ${table} ADD COLUMN ${column} timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP`,
  );
}

export async function up(pgm: MigrationBuilder) {
  for (const [table, source] of CREATED_AT) {
    addTimestamp(pgm, table, 'created_at');
    if (source !== null) {
      // The pruned watermark's own trigger would move updated_at.
      pgm.sql(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
      pgm.sql(`UPDATE ${table} SET created_at = ${source} WHERE ${source} IS NOT NULL`);
      pgm.sql(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
    }
  }
  for (const [table, trigger] of UPDATED_AT) {
    addTimestamp(pgm, table, 'updated_at');
    // A backfill is no change: the circle trigger would log it for CardDAV sync.
    pgm.sql(`ALTER TABLE ${table} DISABLE TRIGGER USER`);
    pgm.sql(`UPDATE ${table} SET updated_at = created_at`);
    pgm.sql(`ALTER TABLE ${table} ENABLE TRIGGER USER`);
    pgm.sql(`
      CREATE TRIGGER ${trigger}
      BEFORE UPDATE ON ${table}
      FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()
    `);
  }
}

export async function down(pgm: MigrationBuilder) {
  for (const [table, trigger] of UPDATED_AT) {
    pgm.sql(`DROP TRIGGER ${trigger} ON ${table}`);
    pgm.sql(`ALTER TABLE ${table} DROP COLUMN updated_at`);
  }
  for (const [table] of CREATED_AT) {
    pgm.sql(`ALTER TABLE ${table} DROP COLUMN created_at`);
  }
}
