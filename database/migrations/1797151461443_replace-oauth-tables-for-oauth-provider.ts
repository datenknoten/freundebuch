import type { ColumnDefinition, MigrationBuilder } from 'node-pg-migrate';

/**
 * Replace the OAuth tables of the Better Auth `mcp` plugin with the schema of
 * `@better-auth/oauth-provider`, which `@better-auth/mcp` builds on.
 *
 * better-auth 1.7 removed the in-core `mcp` plugin together with its
 * oidc-provider schema. The old rows cannot be converted: the new provider
 * keeps access and refresh tokens in separate tables and hashes secrets as
 * base64url SHA-256 instead of hex. `up` therefore drops the old tables, and
 * MCP clients register again through Dynamic Client Registration; users
 * consent once more.
 *
 * Tables and columns are snake_case to match this repo's conventions; the
 * `schema` options in `apps/backend/src/lib/auth.ts` map them to the plugin's
 * camelCase model and field names. `string[]` fields are `jsonb`, because
 * Better Auth stores them as JSON on Postgres.
 *
 * `down` recreates the old tables empty; it cannot restore OAuth data either.
 */

const USER_FK = {
  type: 'text',
  references: { schema: 'auth', name: 'user' },
  onDelete: 'CASCADE',
  onUpdate: 'CASCADE',
} as const satisfies ColumnDefinition;

const SESSION_FK = {
  type: 'text',
  references: { schema: 'auth', name: 'session' },
  onDelete: 'SET NULL',
} as const satisfies ColumnDefinition;

const CLIENT_FK = {
  type: 'text',
  notNull: true,
  references: '"auth"."oauth_client"(client_id)',
  onDelete: 'CASCADE',
} as const satisfies ColumnDefinition;

function now(pgm: MigrationBuilder) {
  return {
    type: 'timestamptz',
    notNull: true,
    default: pgm.func('current_timestamp'),
  } satisfies ColumnDefinition;
}

function index(pgm: MigrationBuilder, table: string, column: string) {
  pgm.createIndex({ schema: 'auth', name: table }, column, {
    name: `idx_${table}_${column}`,
  });
}

export async function up(pgm: MigrationBuilder) {
  pgm.dropTable({ schema: 'auth', name: 'oauth_consent' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_access_token' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_application' });

  // Registered OAuth clients; Dynamic Client Registration creates one row per
  // client (claude.ai, Claude Code, ...).
  pgm.createTable(
    { schema: 'auth', name: 'oauth_client' },
    {
      id: { type: 'text', primaryKey: true },
      client_id: { type: 'text', notNull: true, unique: true },
      client_secret: { type: 'text' },
      client_discovery_id: { type: 'text' },
      disabled: { type: 'boolean', default: false },
      skip_consent: { type: 'boolean' },
      enable_end_session: { type: 'boolean' },
      subject_type: { type: 'text' },
      scopes: { type: 'jsonb' },
      client_credentials_scopes: { type: 'jsonb', default: pgm.func("'[]'::jsonb") },
      user_id: USER_FK,
      created_at: { type: 'timestamptz' },
      updated_at: { type: 'timestamptz' },
      name: { type: 'text' },
      uri: { type: 'text' },
      icon: { type: 'text' },
      contacts: { type: 'jsonb' },
      tos: { type: 'text' },
      policy: { type: 'text' },
      software_id: { type: 'text' },
      software_version: { type: 'text' },
      software_statement: { type: 'text' },
      redirect_uris: { type: 'jsonb', notNull: true },
      post_logout_redirect_uris: { type: 'jsonb' },
      backchannel_logout_uri: { type: 'text' },
      backchannel_logout_session_required: { type: 'boolean' },
      token_endpoint_auth_method: { type: 'text' },
      application_type: { type: 'text' },
      jwks: { type: 'text' },
      jwks_uri: { type: 'text' },
      grant_types: { type: 'jsonb' },
      response_types: { type: 'jsonb' },
      require_pkce: { type: 'boolean' },
      dpop_bound_access_tokens: { type: 'boolean', default: false },
      reference_id: { type: 'text' },
      metadata: { type: 'jsonb' },
    },
  );
  index(pgm, 'oauth_client', 'user_id');

  // Protected resources with per-resource token policy (RFC 8707). Empty
  // while the plugin-level defaults apply.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_resource' },
    {
      id: { type: 'text', primaryKey: true },
      identifier: { type: 'text', notNull: true, unique: true },
      name: { type: 'text', notNull: true },
      access_token_ttl: { type: 'integer' },
      refresh_token_ttl: { type: 'integer' },
      signing_algorithm: { type: 'text' },
      signing_key_id: { type: 'text' },
      allowed_scopes: { type: 'jsonb' },
      custom_claims: { type: 'jsonb' },
      dpop_bound_access_tokens_required: { type: 'boolean', default: false },
      disabled: { type: 'boolean', default: false },
      created_at: { type: 'timestamptz' },
      updated_at: { type: 'timestamptz' },
      policy_version: { type: 'integer', default: 1 },
      metadata: { type: 'jsonb' },
    },
  );

  pgm.createTable(
    { schema: 'auth', name: 'oauth_client_resource' },
    {
      id: { type: 'text', primaryKey: true },
      client_id: CLIENT_FK,
      resource_id: {
        type: 'text',
        notNull: true,
        references: '"auth"."oauth_resource"(identifier)',
        onDelete: 'CASCADE',
      },
      metadata: { type: 'jsonb' },
      created_at: { type: 'timestamptz' },
    },
  );
  pgm.addConstraint(
    { schema: 'auth', name: 'oauth_client_resource' },
    'unique_oauth_client_resource',
    { unique: ['client_id', 'resource_id'] },
  );
  index(pgm, 'oauth_client_resource', 'resource_id');

  // Refresh tokens, issued with the `offline_access` scope; stored hashed.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_refresh_token' },
    {
      id: { type: 'text', primaryKey: true },
      token: { type: 'text', notNull: true, unique: true },
      client_id: CLIENT_FK,
      session_id: SESSION_FK,
      user_id: { ...USER_FK, notNull: true },
      reference_id: { type: 'text' },
      authorization_code_id: { type: 'text' },
      resources: { type: 'jsonb' },
      requested_user_info_claims: { type: 'jsonb' },
      expires_at: { type: 'timestamptz', notNull: true },
      created_at: now(pgm),
      revoked: { type: 'timestamptz' },
      rotated_at: { type: 'timestamptz' },
      rotation_replay_response: { type: 'text' },
      rotation_replay_expires_at: { type: 'timestamptz' },
      auth_time: { type: 'timestamptz' },
      confirmation: { type: 'jsonb' },
      scopes: { type: 'jsonb', notNull: true },
    },
  );
  for (const column of ['client_id', 'session_id', 'user_id', 'authorization_code_id']) {
    index(pgm, 'oauth_refresh_token', column);
  }

  // Opaque access tokens, issued when the request names no resource. JWT
  // access tokens for the MCP server are never stored.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_access_token' },
    {
      id: { type: 'text', primaryKey: true },
      token: { type: 'text', notNull: true, unique: true },
      client_id: CLIENT_FK,
      session_id: SESSION_FK,
      user_id: USER_FK,
      reference_id: { type: 'text' },
      authorization_code_id: { type: 'text' },
      resources: { type: 'jsonb' },
      requested_user_info_claims: { type: 'jsonb' },
      refresh_id: {
        type: 'text',
        references: { schema: 'auth', name: 'oauth_refresh_token' },
        onDelete: 'CASCADE',
      },
      expires_at: { type: 'timestamptz', notNull: true },
      created_at: now(pgm),
      revoked: { type: 'timestamptz' },
      confirmation: { type: 'jsonb' },
      scopes: { type: 'jsonb', notNull: true },
    },
  );
  for (const column of [
    'client_id',
    'session_id',
    'user_id',
    'authorization_code_id',
    'refresh_id',
  ]) {
    index(pgm, 'oauth_access_token', column);
  }

  // Remembered consent, so a user is asked only once per client and scope set.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_consent' },
    {
      id: { type: 'text', primaryKey: true },
      client_id: CLIENT_FK,
      user_id: USER_FK,
      reference_id: { type: 'text' },
      resources: { type: 'jsonb' },
      requested_user_info_claims: { type: 'jsonb' },
      scopes: { type: 'jsonb', notNull: true },
      created_at: now(pgm),
      updated_at: now(pgm),
    },
  );
  index(pgm, 'oauth_consent', 'client_id');
  index(pgm, 'oauth_consent', 'user_id');

  // Single-use `private_key_jwt` assertion ids; the row id is the digest.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_client_assertion' },
    {
      id: { type: 'text', primaryKey: true },
      expires_at: { type: 'timestamptz', notNull: true },
    },
  );

  // Signing keys of the jwt plugin; private keys are encrypted with the secret.
  pgm.createTable(
    { schema: 'auth', name: 'jwks' },
    {
      id: { type: 'text', primaryKey: true },
      public_key: { type: 'text', notNull: true },
      private_key: { type: 'text', notNull: true },
      created_at: now(pgm),
      expires_at: { type: 'timestamptz' },
      alg: { type: 'text' },
      crv: { type: 'text' },
    },
  );
}

export async function down(pgm: MigrationBuilder) {
  pgm.dropTable({ schema: 'auth', name: 'jwks' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_client_assertion' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_consent' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_access_token' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_refresh_token' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_client_resource' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_resource' });
  pgm.dropTable({ schema: 'auth', name: 'oauth_client' });

  // The tables of 1779667600000_oauth-provider, with the user FKs of
  // 1779668100000_unify-user-identity.
  pgm.createTable(
    { schema: 'auth', name: 'oauth_application' },
    {
      id: { type: 'text', primaryKey: true },
      name: { type: 'text', notNull: true },
      icon: { type: 'text' },
      metadata: { type: 'text' },
      client_id: { type: 'text', notNull: true, unique: true },
      client_secret: { type: 'text' },
      redirect_urls: { type: 'text', notNull: true },
      type: { type: 'text', notNull: true },
      disabled: { type: 'boolean', notNull: true, default: false },
      user_id: {
        ...USER_FK,
        comment: 'Owner of the client registration (nullable for anonymous DCR)',
      },
      created_at: now(pgm),
      updated_at: now(pgm),
    },
  );
  index(pgm, 'oauth_application', 'user_id');

  pgm.createTable(
    { schema: 'auth', name: 'oauth_access_token' },
    {
      id: { type: 'text', primaryKey: true },
      access_token: { type: 'text', notNull: true, unique: true },
      refresh_token: { type: 'text', unique: true },
      access_token_expires_at: { type: 'timestamptz' },
      refresh_token_expires_at: { type: 'timestamptz' },
      client_id: { type: 'text', notNull: true },
      user_id: USER_FK,
      scopes: { type: 'text' },
      created_at: now(pgm),
      updated_at: now(pgm),
    },
  );
  index(pgm, 'oauth_access_token', 'client_id');
  index(pgm, 'oauth_access_token', 'user_id');

  pgm.createTable(
    { schema: 'auth', name: 'oauth_consent' },
    {
      id: { type: 'text', primaryKey: true },
      client_id: { type: 'text', notNull: true },
      user_id: { ...USER_FK, notNull: true },
      scopes: { type: 'text' },
      consent_given: { type: 'boolean', notNull: true, default: false },
      created_at: now(pgm),
      updated_at: now(pgm),
    },
  );
  index(pgm, 'oauth_consent', 'client_id');
  index(pgm, 'oauth_consent', 'user_id');
}
