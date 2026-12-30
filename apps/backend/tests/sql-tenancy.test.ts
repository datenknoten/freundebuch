import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { USER_OWNED } from './user-owned-tables.js';

const QUERY_DIR = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/models/queries',
);

/**
 * Queries that legitimately do not scope by user, each for a stated reason.
 * Adding a name here is a deliberate decision, not a way to silence the test.
 */
const ALLOWLIST: Record<string, string> = {
  // Maintenance and cron work, never reached from a request.
  DeleteExpiredAddressCacheEntries: 'maintenance: no user context',
  TrimAddressCache: 'maintenance: size bound on the shared geocoder cache, no user context',
  PruneFriendChanges: 'maintenance: retention sweep across all users',
  ClaimChannelForNotification: 'cron: channel already resolved by GetEnabledChannelsDueAt',
  UpdateAppPasswordLastUsed: 'app password already authenticated by its hash',
  // Identity-keyed: the parameter *is* the authenticated auth."user".id, and the
  // only user-owned table reached is that row's own self-profile.
  GetUserWithSelfProfile: 'keyed by the authenticated user id',
  GetUserSelfProfile: 'keyed by the authenticated user id',
  HasSelfProfile: 'keyed by the authenticated user id',
  GetSelfProfileExternalId: 'internal id read from the authenticated user row',
  // Internal-id helpers: the caller resolved ownership before calling them.
  GetAppPasswordsByUserIdAndPrefix: 'internal user id from an ownership-checked lookup',
  GetRulesForTypeInternal: 'internal type id resolved by an ownership-checked query',
  GetCollectiveTypeIdForCollective: 'internal collective id already ownership-checked',
  GetOtherActiveMembers: 'internal collective id already ownership-checked',
  AddMembership: 'internal ids already ownership-checked in the same transaction',
  CheckRelationshipExists: 'internal friend ids already ownership-checked',
  CreateRelationshipWithSource: 'internal friend ids already ownership-checked',
  DeleteRelationshipsByMembershipId: 'internal membership id already ownership-checked',
};

interface Block {
  name: string;
  file: string;
  sql: string;
}

function isSqlFile(file: string) {
  return file.endsWith('.sql');
}

function readBlocks() {
  const blocks: Block[] = [];
  for (const file of readdirSync(QUERY_DIR).filter(isSqlFile)) {
    const contents = readFileSync(path.join(QUERY_DIR, file), 'utf8');
    // PgTyped delimits queries with `/* @name Foo */`.
    const parts = contents.split(/\/\*\s*@name\s+(\w+)\s*\*\//);
    for (let i = 1; i < parts.length; i += 2) {
      const name = parts[i];
      const sql = parts[i + 1];
      if (name !== undefined && sql !== undefined) {
        blocks.push({ name, file, sql });
      }
    }
  }
  return blocks;
}

/**
 * A query that touches a user-owned table must prove ownership by joining
 * `auth.users` on `external_id` (directly or through a parent), because
 * `external_id` values are handed to clients and a client can send someone
 * else's.
 */
function touchesUserOwnedTable(block: Block) {
  return USER_OWNED.some((table) => block.sql.includes(table));
}

describe('PgTyped query tenancy', () => {
  const blocks = readBlocks();

  it('finds every query block', () => {
    expect(blocks.length).toBeGreaterThan(150);
  });

  it('scopes every query on a user-owned table to auth.users', () => {
    const offenders = blocks
      .filter(touchesUserOwnedTable)
      .filter((block) => block.sql.includes('auth.users') === false)
      .filter((block) => ALLOWLIST[block.name] === undefined)
      .map((block) => `${block.file}: ${block.name}`);

    expect(offenders).toEqual([]);
  });

  /**
   * An entry is stale in two ways: the query is gone, or the query has since
   * grown its own `auth.users` join and no longer needs the exemption. The
   * second case is the dangerous one — a leftover entry keeps the query
   * exempt if the join is ever removed again.
   */
  it('keeps the allowlist free of stale entries', () => {
    const byName = new Map(blocks.map((block) => [block.name, block]));
    function isStale(name: string) {
      const block = byName.get(name);
      return block === undefined || block.sql.includes('auth.users') === true;
    }
    const stale = Object.keys(ALLOWLIST).filter(isStale);

    expect(stale).toEqual([]);
  });
});

/** Rows that belong to a soft-deletable parent: friends or collectives. */
const SUB_RESOURCES = [
  'friends.friend_phones',
  'friends.friend_emails',
  'friends.friend_addresses',
  'friends.friend_urls',
  'friends.friend_dates',
  'friends.friend_social_profiles',
  'friends.friend_professional_history',
  'friends.friend_met_info',
  'friends.friend_relationships',
  'friends.friend_circles',
  'friends.friend_notes',
  'collectives.collective_memberships',
  'collectives.collective_phones',
  'collectives.collective_emails',
  'collectives.collective_addresses',
  'collectives.collective_urls',
  'collectives.collective_circle_memberships',
];

/** Sub-resource queries that need no `deleted_at` check, each for a stated reason. */
const DELETED_PARENT_ALLOWLIST: Record<string, string> = {
  MergeCircles: 'moves the links of deleted friends too, so a restore keeps them',
  AddMembership: 'internal ids of a live collective and friend, checked in the same transaction',
  CreateRelationshipWithSource: 'internal ids of live friends, checked in the same transaction',
  CheckRelationshipExists: 'internal ids of live friends, checked in the same transaction',
  DeleteRelationshipsByMembershipId: 'removes what a membership created, even for a deleted friend',
};

describe('soft-deleted parents', () => {
  function touchesSubResource(block: Block) {
    function isNamed(table: string) {
      return new RegExp(`\\b${table}\\b`).test(block.sql);
    }
    return SUB_RESOURCES.some(isNamed);
  }

  const blocks = readBlocks().filter(touchesSubResource);

  function ignoresDeletion(block: Block) {
    return /deleted_at\s+IS\s+NULL/i.test(block.sql) === false;
  }

  it('re-checks that the parent is not deleted in every sub-resource query', () => {
    const offenders = blocks
      .filter(ignoresDeletion)
      .filter((block) => DELETED_PARENT_ALLOWLIST[block.name] === undefined)
      .map((block) => `${block.file}: ${block.name}`);

    expect(offenders).toEqual([]);
  });

  it('keeps the allowlist free of stale entries', () => {
    const needed = new Set(blocks.filter(ignoresDeletion).map((block) => block.name));

    expect(
      Object.keys(DELETED_PARENT_ALLOWLIST).filter((name) => needed.has(name) === false),
    ).toEqual([]);
  });
});
