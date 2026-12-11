import type { MigrationBuilder } from 'node-pg-migrate';

/**
 * Store MCP OAuth access tokens, refresh tokens and client secrets as sha256
 * hex instead of plaintext.
 *
 * From this migration on, `apps/backend/src/lib/oauth-secret-hashing.ts`
 * hashes these values on every write and lookup. Existing MCP connections keep
 * working: clients present the raw value, which hashes to the stored one.
 * Public clients store an empty secret; it stays empty.
 *
 * `down` cannot restore the raw values. It deletes all tokens and every
 * confidential client, so MCP clients of a rolled-back instance must connect
 * again.
 */
export async function up(pgm: MigrationBuilder) {
  pgm.sql(`
    UPDATE auth.oauth_access_token
    SET access_token = encode(sha256(convert_to(access_token, 'UTF8')), 'hex'),
        refresh_token = CASE
          WHEN refresh_token IS NULL THEN NULL
          ELSE encode(sha256(convert_to(refresh_token, 'UTF8')), 'hex')
        END;
  `);
  pgm.sql(`
    UPDATE auth.oauth_application
    SET client_secret = encode(sha256(convert_to(client_secret, 'UTF8')), 'hex')
    WHERE client_secret IS NOT NULL AND client_secret <> '';
  `);
}

export async function down(pgm: MigrationBuilder) {
  pgm.sql('DELETE FROM auth.oauth_access_token;');
  pgm.sql(`
    DELETE FROM auth.oauth_application
    WHERE client_secret IS NOT NULL AND client_secret <> '';
  `);
}
