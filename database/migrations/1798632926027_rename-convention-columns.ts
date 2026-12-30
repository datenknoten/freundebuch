import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Boolean columns read as questions, and a friend is a friend: rename
 * `friend_dates.year_known` and `collective_memberships.contact_id`. The two
 * card change functions read the membership column by name, so they are
 * replaced with it.
 */
const FRIEND_DATES = { schema: 'friends', name: 'friend_dates' };
const MEMBERSHIPS = { schema: 'collectives', name: 'collective_memberships' };

function replaceCardChangeFunctions(pgm: MigrationBuilder, memberColumn: string) {
  pgm.sql(`
    CREATE OR REPLACE FUNCTION collectives.log_membership_card_change()
    RETURNS trigger AS $$
    BEGIN
      IF TG_OP = 'INSERT' THEN
        PERFORM collectives.log_group_card_update(NEW.collective_id);
        RETURN NULL;
      END IF;

      IF TG_OP = 'DELETE' THEN
        PERFORM collectives.log_group_card_update(OLD.collective_id);
        RETURN NULL;
      END IF;

      -- Role, notes and dates are not on the group card.
      IF OLD.is_active IS NOT DISTINCT FROM NEW.is_active
         AND OLD.${memberColumn} IS NOT DISTINCT FROM NEW.${memberColumn}
         AND OLD.collective_id IS NOT DISTINCT FROM NEW.collective_id THEN
        RETURN NULL;
      END IF;

      PERFORM collectives.log_group_card_update(NEW.collective_id);
      IF OLD.collective_id <> NEW.collective_id THEN
        PERFORM collectives.log_group_card_update(OLD.collective_id);
      END IF;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;
  `);

  pgm.sql(`
    CREATE OR REPLACE FUNCTION collectives.log_member_visibility_card_change()
    RETURNS trigger AS $$
    BEGIN
      INSERT INTO friends.friend_changes (friend_id, user_id, change_type, friend_external_id)
      SELECT NULL, c.user_id, 'update', c.external_id
      FROM collectives.collective_memberships m
      JOIN collectives.collectives c ON c.id = m.collective_id
      WHERE m.${memberColumn} = NEW.id
        AND m.is_active
        AND c.deleted_at IS NULL;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;
  `);
}

export async function up(pgm: MigrationBuilder) {
  pgm.renameColumn(FRIEND_DATES, 'year_known', 'is_year_known');
  pgm.renameColumn(MEMBERSHIPS, 'contact_id', 'friend_id');
  pgm.sql(
    'ALTER INDEX collectives.idx_collective_memberships_contact_id RENAME TO idx_collective_memberships_friend_id',
  );
  replaceCardChangeFunctions(pgm, 'friend_id');
}

export async function down(pgm: MigrationBuilder) {
  pgm.renameColumn(FRIEND_DATES, 'is_year_known', 'year_known');
  pgm.renameColumn(MEMBERSHIPS, 'friend_id', 'contact_id');
  pgm.sql(
    'ALTER INDEX collectives.idx_collective_memberships_friend_id RENAME TO idx_collective_memberships_contact_id',
  );
  replaceCardChangeFunctions(pgm, 'contact_id');
}
