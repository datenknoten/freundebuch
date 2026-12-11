import type { BetterAuthPlugin, DBAdapter, DBTransactionAdapter } from 'better-auth';
import { hashOAuthSecret } from '../utils/hash-oauth-secret.js';

/**
 * Fields that hold bearer credentials, per Better Auth model. The `mcp`
 * plugin stores them raw; this plugin hashes them on every write and every
 * lookup, so the database only ever holds sha256 hex.
 */
const HASHED_FIELDS: Record<string, readonly string[] | undefined> = {
  oauthAccessToken: ['accessToken', 'refreshToken'],
  oauthApplication: ['clientSecret'],
};

interface WhereLike {
  field: string;
  value: unknown;
}

/**
 * An empty string stays empty: public clients store `""` as their secret,
 * and hashing it would turn "no secret" into a real-looking one.
 */
function hashValue<V>(value: V): V {
  if (typeof value === 'string') {
    return (value === '' ? value : hashOAuthSecret(value)) as V;
  }
  if (Array.isArray(value) === true) {
    return (value as unknown[]).map(hashValue) as V;
  }
  return value;
}

function hashRecord<R extends Record<string, unknown>>(model: string, record: R) {
  const fields = HASHED_FIELDS[model];
  if (fields === undefined) {
    return record;
  }
  const hashed: Record<string, unknown> = { ...record };
  for (const field of fields) {
    if (hashed[field] !== undefined && hashed[field] !== null) {
      hashed[field] = hashValue(hashed[field]);
    }
  }
  return hashed as R;
}

function hashWhere<W extends WhereLike>(model: string, where: W[]): W[];
function hashWhere<W extends WhereLike>(model: string, where: W[] | undefined): W[] | undefined;
function hashWhere<W extends WhereLike>(model: string, where: W[] | undefined) {
  const fields = HASHED_FIELDS[model];
  if (fields === undefined || where === undefined) {
    return where;
  }
  return where.map((clause) =>
    fields.includes(clause.field) === true ? { ...clause, value: hashValue(clause.value) } : clause,
  );
}

/**
 * Rows come back unchanged: callers already hold the raw value they looked
 * up or generated, and the stored hash is never sent to a client.
 */
function wrapOperations(adapter: DBTransactionAdapter) {
  return {
    ...adapter,
    create(data) {
      return adapter.create({
        ...data,
        data: hashRecord(data.model, data.data as Record<string, unknown>),
      });
    },
    findOne(data) {
      return adapter.findOne({ ...data, where: hashWhere(data.model, data.where) });
    },
    findMany(data) {
      return adapter.findMany({ ...data, where: hashWhere(data.model, data.where) });
    },
    count(data) {
      return adapter.count({ ...data, where: hashWhere(data.model, data.where) });
    },
    update(data) {
      return adapter.update({
        ...data,
        where: hashWhere(data.model, data.where),
        update: hashRecord(data.model, data.update),
      });
    },
    updateMany(data) {
      return adapter.updateMany({
        ...data,
        where: hashWhere(data.model, data.where),
        update: hashRecord(data.model, data.update),
      });
    },
    delete(data) {
      return adapter.delete({ ...data, where: hashWhere(data.model, data.where) });
    },
    deleteMany(data) {
      return adapter.deleteMany({ ...data, where: hashWhere(data.model, data.where) });
    },
    consumeOne(data) {
      return adapter.consumeOne({ ...data, where: hashWhere(data.model, data.where) });
    },
    incrementOne(data) {
      return adapter.incrementOne({ ...data, where: hashWhere(data.model, data.where) });
    },
  } satisfies DBTransactionAdapter;
}

function wrapAdapter(adapter: DBAdapter) {
  return {
    ...wrapOperations(adapter),
    transaction(callback) {
      return adapter.transaction((trx) => callback(wrapOperations(trx)));
    },
  } satisfies DBAdapter;
}

/**
 * Stores MCP OAuth access tokens, refresh tokens and client secrets as
 * sha256 hex. Better Auth runs every plugin `init` before it builds its
 * internal adapter, and its endpoints read `ctx.context.adapter` per request,
 * so replacing the adapter here covers every read and write. Schema field
 * transforms cannot do this: Better Auth does not apply them to where
 * clauses.
 *
 * Client secrets arrive raw at the token endpoint and Better Auth compares
 * them with the stored value, so routes/auth.ts hashes the presented secret
 * before the request reaches Better Auth.
 */
export function oauthSecretHashing() {
  return {
    id: 'oauth-secret-hashing',
    init(ctx) {
      return { context: { adapter: wrapAdapter(ctx.adapter) } };
    },
  } satisfies BetterAuthPlugin;
}
