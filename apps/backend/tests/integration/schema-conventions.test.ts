import { globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { USER_OWNED } from '../user-owned-tables.js';
import { cloneTemplateDatabase, dropClonedDatabase, ignorePoolError } from './auth.helpers.js';
import { SUITE_HOOK_TIMEOUT_MS } from './timeouts.js';

const REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** Managed by Better Auth: singular names, TEXT ids and its own timestamps. */
const BETTER_AUTH_TABLES = [
  'user',
  'session',
  'account',
  'verification',
  'passkey',
  'jwks',
  'oauth_client',
  'oauth_resource',
  'oauth_client_resource',
  'oauth_refresh_token',
  'oauth_access_token',
  'oauth_consent',
  'oauth_client_assertion',
];

const SCHEMAS = ['auth', 'friends', 'encounters', 'collectives', 'geodata', 'system'];

/** The application tables; extension tables (PostGIS, tiger) and the migration log are not ours. */
const APP_TABLES = `WITH RECURSIVE t AS (
  SELECT c.oid, n.nspname AS schema, c.relname AS name, n.nspname || '.' || c.relname AS qualified,
    (n.nspname = 'auth' AND c.relname = ANY($1::text[])) AS is_better_auth,
    c.relrowsecurity
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p')
    AND n.nspname NOT LIKE 'pg\\_%'
    AND n.nspname <> 'information_schema'
    AND NOT (n.nspname = 'public' AND c.relname = 'pgmigrations')
    AND NOT EXISTS (
      SELECT 1 FROM pg_depend d
      WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e'
    )
),
col AS (
  SELECT t.*, a.attnum, a.attname, a.atttypid, a.attnotnull,
    pg_get_expr(ad.adbin, ad.adrelid) AS column_default
  FROM t
  JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum > 0 AND NOT a.attisdropped
  LEFT JOIN pg_attrdef ad ON ad.adrelid = a.attrelid AND ad.adnum = a.attnum
),
fk AS (
  SELECT t.qualified, t.name, t.oid, t.is_better_auth, k.conname, k.conkey, k.confrelid,
    k.confdeltype,
    (SELECT a.attname FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = k.conkey[1])
      AS first_column
  FROM t
  JOIN pg_constraint k ON k.conrelid = t.oid AND k.contype = 'f'
)`;

/** A `created_at`-like column: `timestamptz NOT NULL` that defaults to the insert time. */
const INSERT_TIME = `atttypid = 'timestamptz'::regtype AND attnotnull
  AND column_default IN ('now()', 'CURRENT_TIMESTAMP')`;

interface Rule {
  name: string;
  /** Selects one `offender` per violation; `$1` is the Better Auth table list. */
  query: string;
  /** Offenders to which the rule does not apply, each with the reason. */
  exemptions?: Record<string, string>;
}

const RULES: Rule[] = [
  {
    name: 'every table lives in a domain schema',
    query: `SELECT qualified AS offender FROM t
      WHERE schema NOT IN (${SCHEMAS.map((schema) => `'${schema}'`).join(', ')})`,
  },
  {
    name: 'every table has a serial integer primary key named id',
    query: `SELECT qualified AS offender FROM t
      WHERE NOT is_better_auth AND NOT EXISTS (
        SELECT 1 FROM col
        JOIN pg_constraint k ON k.conrelid = col.oid AND k.contype = 'p' AND k.conkey = ARRAY[col.attnum]
        WHERE col.oid = t.oid AND col.attname = 'id'
          AND col.atttypid IN ('int4'::regtype, 'int8'::regtype)
          AND col.column_default LIKE 'nextval(%'
      )`,
    exemptions: {
      'friends.relationship_types': 'the TEXT key is the identifier',
      'friends.friend_changes_pruned': 'one row per user, the primary key is user_id',
    },
  },
  {
    // Junction tables (a primary key or unique constraint of exactly two foreign
    // key columns) are addressed by their parents and need no external_id.
    name: 'every table has a unique external_id uuid',
    query: `SELECT qualified AS offender FROM t
      WHERE NOT is_better_auth
        AND NOT EXISTS (
          SELECT 1 FROM col
          JOIN pg_index i ON i.indrelid = col.oid AND i.indisunique AND i.indpred IS NULL
            AND i.indnkeyatts = 1 AND i.indkey[0] = col.attnum
          WHERE col.oid = t.oid AND col.attname = 'external_id' AND col.atttypid = 'uuid'::regtype
            AND col.attnotnull AND col.column_default = 'gen_random_uuid()'
        )
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint p
          WHERE p.conrelid = t.oid AND p.contype IN ('p', 'u') AND cardinality(p.conkey) = 2
            AND (
              SELECT count(DISTINCT f.conkey[1]) FROM pg_constraint f
              WHERE f.conrelid = t.oid AND f.contype = 'f' AND cardinality(f.conkey) = 1
                AND f.conkey[1] = ANY(p.conkey)
            ) = 2
        )`,
    exemptions: {
      'friends.relationship_types': 'the TEXT key is the identifier',
      'friends.search_history': 'addressed by (user_id, query)',
      'friends.friend_changes': 'sync log, addressed by its sequence number (the sync token)',
      'friends.friend_changes_pruned': 'sync bookkeeping, never addressed by a client',
      'collectives.collective_relationship_rules': 'system rules, read per collective type',
    },
  },
  {
    name: 'no column uses a padded, limited, unbounded-precision or zone-less type',
    query: `SELECT qualified || '.' || attname AS offender FROM col
      JOIN pg_type ty ON ty.oid = col.atttypid
      WHERE ltrim(ty.typname, '_') IN ('varchar', 'bpchar', 'json', 'timestamp', 'money')`,
  },
  {
    name: 'boolean columns read as questions',
    query: `SELECT qualified || '.' || attname AS offender FROM col
      WHERE NOT is_better_auth AND atttypid = 'bool'::regtype
        AND attname !~ '^(is|has|can|should)_'`,
  },
  {
    name: 'table and column names are snake_case',
    query: `SELECT qualified || '.' || attname AS offender FROM col
      WHERE name !~ '^[a-z][a-z0-9_]*$' OR attname !~ '^[a-z][a-z0-9_]*$'`,
  },
  {
    name: 'table names are plural',
    query: `SELECT qualified AS offender FROM t WHERE NOT is_better_auth AND name NOT LIKE '%s'`,
    exemptions: {
      'friends.friend_met_info': 'mass noun',
      'friends.friend_professional_history': 'mass noun',
      'friends.search_history': 'mass noun',
      'system.address_cache': 'mass noun',
      'friends.friend_changes_pruned': 'plural noun plus a qualifier',
    },
  },
  {
    name: 'every foreign key states what a delete does',
    query: `SELECT qualified || '.' || conname AS offender FROM fk WHERE confdeltype = 'a'`,
  },
  {
    name: 'foreign keys are named fk_<table>_<column>',
    query: `SELECT qualified || '.' || conname AS offender FROM fk
      WHERE NOT is_better_auth AND conname <> left('fk_' || name || '_' || first_column, 63)`,
  },
  {
    name: 'foreign key columns end in _id',
    query: `SELECT fk.qualified || '.' || a.attname AS offender FROM fk
      JOIN pg_attribute a ON a.attrelid = fk.oid AND a.attnum = ANY(fk.conkey)
      WHERE a.attname NOT LIKE '%\\_id'`,
  },
  {
    name: 'every foreign key has an index on its first column',
    query: `SELECT qualified || '.' || first_column AS offender FROM fk
      WHERE NOT EXISTS (
        SELECT 1 FROM pg_index i
        WHERE i.indrelid = fk.oid AND i.indisvalid AND i.indkey[0] = fk.conkey[1]
          AND (i.indpred IS NULL
            OR pg_get_expr(i.indpred, i.indrelid) = '(' || first_column || ' IS NOT NULL)')
      )`,
  },
  {
    name: 'indexes without a constraint start with idx_',
    query: `SELECT t.schema || '.' || c.relname AS offender FROM t
      JOIN pg_index i ON i.indrelid = t.oid
      JOIN pg_class c ON c.oid = i.indexrelid
      WHERE NOT t.is_better_auth AND c.relname NOT LIKE 'idx\\_%'
        AND NOT EXISTS (
          SELECT 1 FROM pg_constraint k WHERE k.conindid = i.indexrelid AND k.contype IN ('p', 'u', 'x')
        )`,
  },
  {
    name: 'no two indexes cover the same keys',
    query: `SELECT t.qualified || ': ' || string_agg(c.relname, ', ' ORDER BY c.relname) AS offender
      FROM t
      JOIN pg_index i ON i.indrelid = t.oid
      JOIN pg_class c ON c.oid = i.indexrelid
      GROUP BY t.qualified, i.indkey::text, i.indclass::text, i.indoption::text,
        pg_get_expr(i.indexprs, i.indrelid), pg_get_expr(i.indpred, i.indrelid)
      HAVING count(*) > 1`,
  },
  {
    name: 'no table uses row level security',
    query: 'SELECT qualified AS offender FROM t WHERE relrowsecurity',
  },
  {
    name: 'every schema and table explains itself',
    query: `SELECT qualified AS offender FROM t
        WHERE NOT is_better_auth AND obj_description(oid, 'pg_class') IS NULL
      UNION ALL
      SELECT DISTINCT schema AS offender FROM t
        WHERE obj_description(schema::regnamespace, 'pg_namespace') IS NULL`,
  },
  {
    name: '*_date columns are dates and *_at columns are instants',
    query: `SELECT qualified || '.' || attname AS offender FROM col
      WHERE (attname LIKE '%\\_date' AND atttypid <> 'date'::regtype)
        OR (attname LIKE '%\\_at' AND atttypid <> 'timestamptz'::regtype)`,
  },
];

/** Append-only logs whose event column records when the row was inserted. */
const CREATION_COLUMNS: Record<string, string> = {
  'friends.friend_changes': 'changed_at',
};

/** Tables that SQL in the app or the CardDAV server updates, including upserts. */
function findUpdateTargets() {
  const files = [
    ...globSync('apps/backend/src/**/*.{sql,ts}', { cwd: REPO_ROOT }),
    ...globSync('apps/sabredav/src/**/*.php', { cwd: REPO_ROOT }),
  ].filter((file) => file.endsWith('.queries.ts') === false);
  const targets = new Set<string>();
  for (const file of files) {
    const source = readFileSync(path.join(REPO_ROOT, file), 'utf8');
    const matches = source.matchAll(
      /\bUPDATE\s+([a-z_]+\.[a-z_]+)|\bINSERT\s+INTO\s+([a-z_]+\.[a-z_]+)[^;]*?\bDO\s+UPDATE\b/g,
    );
    for (const match of matches) {
      const table = match[1] ?? match[2];
      if (table !== undefined) {
        targets.add(table);
      }
    }
  }
  return [...targets];
}

interface OffenderRow {
  offender: string;
}

function offenderOf(row: OffenderRow) {
  return row.offender;
}

describe('database schema conventions', () => {
  let pool: pg.Pool;
  let databaseName: string;

  beforeAll(async () => {
    const clone = await cloneTemplateDatabase();
    databaseName = clone.databaseName;
    pool = new pg.Pool({ connectionString: clone.databaseUri, max: 1 });
    pool.on('error', ignorePoolError);
  }, SUITE_HOOK_TIMEOUT_MS);

  afterAll(async () => {
    await pool.end();
    await dropClonedDatabase(databaseName);
  }, SUITE_HOOK_TIMEOUT_MS);

  async function findOffenders(query: string, ...params: unknown[]) {
    const result = await pool.query<OffenderRow>(`${APP_TABLES} ${query}`, [
      BETTER_AUTH_TABLES,
      ...params,
    ]);
    return result.rows.map(offenderOf).sort();
  }

  it('knows every Better Auth table', async () => {
    const present = await findOffenders('SELECT name AS offender FROM t WHERE is_better_auth');

    expect(present).toEqual([...BETTER_AUTH_TABLES].sort());
  });

  it.each(RULES)('$name', async (rule) => {
    const exemptions = Object.keys(rule.exemptions ?? {});
    const offenders = await findOffenders(rule.query);

    expect(offenders.filter((offender) => exemptions.includes(offender) === false)).toEqual([]);
    expect(exemptions.filter((exempt) => offenders.includes(exempt) === false)).toEqual([]);
  });

  it('every table records when a row was created', async () => {
    const offenders = await findOffenders(
      `SELECT qualified AS offender FROM t
        WHERE NOT is_better_auth AND NOT EXISTS (
          SELECT 1 FROM col WHERE col.oid = t.oid AND attname = 'created_at' AND ${INSERT_TIME}
        )`,
    );
    const logs = await findOffenders(
      `SELECT qualified AS offender FROM col
        WHERE qualified || '.' || attname = ANY($2::text[]) AND ${INSERT_TIME}`,
      Object.entries(CREATION_COLUMNS).map(([table, column]) => `${table}.${column}`),
    );

    expect(offenders.filter((table) => CREATION_COLUMNS[table] === undefined)).toEqual([]);
    expect(logs).toEqual(Object.keys(CREATION_COLUMNS).sort());
    expect(Object.keys(CREATION_COLUMNS).filter((t) => offenders.includes(t) === false)).toEqual(
      [],
    );
  });

  it('every updated table maintains updated_at with the trigger', async () => {
    const offenders = await findOffenders(
      `SELECT qualified AS offender FROM t
        WHERE NOT is_better_auth
          AND (qualified = ANY($2::text[])
            OR EXISTS (SELECT 1 FROM col WHERE col.oid = t.oid AND attname = 'updated_at'))
          AND NOT (
            EXISTS (
              SELECT 1 FROM col WHERE col.oid = t.oid AND attname = 'updated_at' AND ${INSERT_TIME}
            )
            AND EXISTS (
              SELECT 1 FROM pg_trigger tg
              JOIN pg_proc p ON p.oid = tg.tgfoid
              WHERE tg.tgrelid = t.oid AND NOT tg.tgisinternal AND tg.tgenabled <> 'D'
                AND p.proname = 'update_updated_at_column'
                -- tgtype bits: 1 = FOR EACH ROW, 2 = BEFORE, 16 = UPDATE
                AND (tg.tgtype & 19) = 19
            )
          )`,
      findUpdateTargets(),
    );

    expect(offenders).toEqual([]);
  });

  it('only friends and collectives are soft-deleted', async () => {
    const offenders = await findOffenders(
      "SELECT qualified AS offender FROM col WHERE attname = 'deleted_at'",
    );

    expect(offenders).toEqual(['collectives.collectives', 'friends.friends']);
  });

  it('every table that reaches auth.users is covered by the tenancy test', async () => {
    const owned = await findOffenders(
      `, owned AS (
        SELECT qualified, oid FROM t WHERE qualified = 'auth.users'
        UNION
        SELECT fk.qualified, fk.oid FROM owned JOIN fk ON fk.confrelid = owned.oid
        WHERE NOT fk.is_better_auth
      )
      SELECT qualified AS offender FROM owned WHERE qualified <> 'auth.users'`,
    );

    expect(owned).toEqual([...USER_OWNED].sort());
  });

  it('auth.users stays a bare integer anchor', async () => {
    const columns = await findOffenders(
      "SELECT attname AS offender FROM col WHERE qualified = 'auth.users'",
    );

    expect(columns).toEqual(['created_at', 'external_id', 'id', 'updated_at']);
  });
});
