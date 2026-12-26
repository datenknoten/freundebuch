import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Mark a friend as deceased, optionally with a date of death.
 *
 * - `is_deceased` is the marker itself. It can be true without a date,
 *   because people often know that someone died but not when.
 * - `deceased_date` holds the date of death normalized to its precision:
 *   `YYYY-MM-01` for month precision, `YYYY-01-01` for year precision, so the
 *   same fact always stores as the same value.
 * - `deceased_date_precision` says how much of `deceased_date` is known
 *   (`day`, `month` or `year`). It is set exactly when the date is set.
 *
 * The state maps to the vCard `DEATHDATE` property (RFC 6474), so
 * `log_friend_change` has to treat changes of these columns as meaningful.
 * Without that, an incremental CardDAV sync never reports a deceased change
 * made in the web app. The change-type logic stays as it is: these changes
 * log as `update`.
 */
const UP = `
    DECLARE
      v_change_type TEXT;
    BEGIN
      IF TG_OP = 'INSERT' THEN
        INSERT INTO friends.friend_changes (friend_id, user_id, change_type, friend_external_id)
        VALUES (NEW.id, NEW.user_id, 'create', NEW.external_id);
        RETURN NEW;
      ELSIF TG_OP = 'UPDATE' THEN
        -- Check if this is a meaningful change (excluding removed professional columns)
        IF OLD.display_name IS DISTINCT FROM NEW.display_name
           OR OLD.name_prefix IS DISTINCT FROM NEW.name_prefix
           OR OLD.name_first IS DISTINCT FROM NEW.name_first
           OR OLD.name_middle IS DISTINCT FROM NEW.name_middle
           OR OLD.name_last IS DISTINCT FROM NEW.name_last
           OR OLD.name_suffix IS DISTINCT FROM NEW.name_suffix
           OR OLD.nickname IS DISTINCT FROM NEW.nickname
           OR OLD.photo_url IS DISTINCT FROM NEW.photo_url
           OR OLD.interests IS DISTINCT FROM NEW.interests
           OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at
           OR OLD.archived_at IS DISTINCT FROM NEW.archived_at
           OR OLD.is_deceased IS DISTINCT FROM NEW.is_deceased
           OR OLD.deceased_date IS DISTINCT FROM NEW.deceased_date
           OR OLD.deceased_date_precision IS DISTINCT FROM NEW.deceased_date_precision
        THEN
          -- Determine change type. Archiving hides the card from every read
          -- path, so a client holding it must be told to drop it.
          IF (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
             OR (NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL) THEN
            v_change_type := 'delete';
          ELSIF (OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL)
             OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL) THEN
            -- The card reappears; the client does not have it to update.
            v_change_type := 'create';
          ELSE
            v_change_type := 'update';
          END IF;

          INSERT INTO friends.friend_changes (friend_id, user_id, change_type, friend_external_id)
          VALUES (NEW.id, NEW.user_id, v_change_type, NEW.external_id);
        END IF;
        RETURN NEW;
      END IF;
      RETURN NULL;
    END;
`;

/** The body of `log_friend_change` before this migration. */
const PREVIOUS = `
    DECLARE
      v_change_type TEXT;
    BEGIN
      IF TG_OP = 'INSERT' THEN
        INSERT INTO friends.friend_changes (friend_id, user_id, change_type, friend_external_id)
        VALUES (NEW.id, NEW.user_id, 'create', NEW.external_id);
        RETURN NEW;
      ELSIF TG_OP = 'UPDATE' THEN
        -- Check if this is a meaningful change (excluding removed professional columns)
        IF OLD.display_name IS DISTINCT FROM NEW.display_name
           OR OLD.name_prefix IS DISTINCT FROM NEW.name_prefix
           OR OLD.name_first IS DISTINCT FROM NEW.name_first
           OR OLD.name_middle IS DISTINCT FROM NEW.name_middle
           OR OLD.name_last IS DISTINCT FROM NEW.name_last
           OR OLD.name_suffix IS DISTINCT FROM NEW.name_suffix
           OR OLD.nickname IS DISTINCT FROM NEW.nickname
           OR OLD.photo_url IS DISTINCT FROM NEW.photo_url
           OR OLD.interests IS DISTINCT FROM NEW.interests
           OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at
           OR OLD.archived_at IS DISTINCT FROM NEW.archived_at
        THEN
          -- Determine change type. Archiving hides the card from every read
          -- path, so a client holding it must be told to drop it.
          IF (NEW.deleted_at IS NOT NULL AND OLD.deleted_at IS NULL)
             OR (NEW.archived_at IS NOT NULL AND OLD.archived_at IS NULL) THEN
            v_change_type := 'delete';
          ELSIF (OLD.archived_at IS NOT NULL AND NEW.archived_at IS NULL)
             OR (OLD.deleted_at IS NOT NULL AND NEW.deleted_at IS NULL) THEN
            -- The card reappears; the client does not have it to update.
            v_change_type := 'create';
          ELSE
            v_change_type := 'update';
          END IF;

          INSERT INTO friends.friend_changes (friend_id, user_id, change_type, friend_external_id)
          VALUES (NEW.id, NEW.user_id, v_change_type, NEW.external_id);
        END IF;
        RETURN NEW;
      END IF;
      RETURN NULL;
    END;
`;

export async function up(pgm: MigrationBuilder) {
  pgm.sql(`
    ALTER TABLE friends.friends
      ADD COLUMN is_deceased BOOLEAN NOT NULL DEFAULT false,
      ADD COLUMN deceased_date DATE,
      ADD COLUMN deceased_date_precision TEXT,
      ADD CONSTRAINT friends_deceased_date_requires_deceased CHECK (is_deceased OR deceased_date IS NULL),
      ADD CONSTRAINT friends_deceased_date_precision_pair CHECK ((deceased_date IS NULL) = (deceased_date_precision IS NULL)),
      ADD CONSTRAINT friends_valid_deceased_date_precision CHECK (deceased_date_precision IN ('day', 'month', 'year'));

    COMMENT ON COLUMN friends.friends.is_deceased IS 'Whether this friend has died';
    COMMENT ON COLUMN friends.friends.deceased_date IS 'Date of death, normalized to its precision (YYYY-MM-01 for month, YYYY-01-01 for year)';
    COMMENT ON COLUMN friends.friends.deceased_date_precision IS 'Precision of deceased_date: day, month or year';
  `);

  pgm.createFunction(
    { schema: 'friends', name: 'log_friend_change' },
    [],
    { returns: 'trigger', language: 'plpgsql', replace: true },
    UP,
  );
}

export async function down(pgm: MigrationBuilder) {
  pgm.createFunction(
    { schema: 'friends', name: 'log_friend_change' },
    [],
    { returns: 'trigger', language: 'plpgsql', replace: true },
    PREVIOUS,
  );

  pgm.sql(`
    ALTER TABLE friends.friends
      DROP COLUMN deceased_date_precision,
      DROP COLUMN deceased_date,
      DROP COLUMN is_deceased;
  `);
}
