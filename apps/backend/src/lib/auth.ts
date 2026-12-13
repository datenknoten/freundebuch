import { mcp } from '@better-auth/mcp';
import { passkey } from '@better-auth/passkey';
import bcrypt from 'bcrypt';
import { betterAuth } from 'better-auth';
import { jwt } from 'better-auth/plugins';
import type { JSONWebKeySet } from 'jose';
import { PostgresDialect } from 'kysely';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { Config } from '../config.js';
import { LegacyUserAllocationError } from '../errors/legacy-user-allocation.error.js';
import { createMailer, type MailConfig } from '../services/mailer.js';
import { isMailConfigured } from '../utils/is-mail-configured.js';
import { resolvePublicBaseUrl } from '../utils/resolve-public-base-url.js';

/** The config keys Better Auth reads; the MCP server supplies the same set. */
export type AuthConfig = MailConfig &
  Pick<
    Config,
    | 'BETTER_AUTH_SECRET'
    | 'BETTER_AUTH_URL'
    | 'DISABLE_SIGNUP'
    | 'ENV'
    | 'FRONTEND_URL'
    | 'LOG_LEVEL'
    | 'RATE_LIMIT_ENABLED'
    | 'WEBAUTHN_RP_ID'
  >;

export interface AuthOptions {
  config: AuthConfig;
  /** The pool from createAuthPool: Better Auth requires search_path=auth. */
  pool: pg.Pool;
  logger: Logger;
}

/** The part of a Better Auth session the app reads. */
export interface AuthSession {
  user: { id: string; email: string };
}

interface HeadersContext {
  headers: Headers;
}

/**
 * The Better Auth surface the app uses. Named here because the inferred
 * `Auth<Options>` type is invariant in its options and references a
 * non-portable @simplewebauthn/server type.
 */
export interface Auth {
  handler(request: Request): Promise<Response>;
  api: {
    getSession(context: HeadersContext): Promise<AuthSession | null>;
    listPasskeys(context: HeadersContext): Promise<unknown>;
    getJwks(): Promise<JSONWebKeySet>;
  };
}

/**
 * Table and column names of the OAuth provider models. The tables are
 * snake_case to match this repo's conventions (migration
 * 1797151461443_replace-oauth-tables-for-oauth-provider); single-word fields
 * need no mapping.
 */
const OAUTH_PROVIDER_SCHEMA = {
  oauthClient: {
    modelName: 'oauth_client',
    fields: {
      clientId: 'client_id',
      clientSecret: 'client_secret',
      clientDiscoveryId: 'client_discovery_id',
      skipConsent: 'skip_consent',
      enableEndSession: 'enable_end_session',
      subjectType: 'subject_type',
      clientCredentialsScopes: 'client_credentials_scopes',
      userId: 'user_id',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      softwareId: 'software_id',
      softwareVersion: 'software_version',
      softwareStatement: 'software_statement',
      redirectUris: 'redirect_uris',
      postLogoutRedirectUris: 'post_logout_redirect_uris',
      backchannelLogoutUri: 'backchannel_logout_uri',
      backchannelLogoutSessionRequired: 'backchannel_logout_session_required',
      tokenEndpointAuthMethod: 'token_endpoint_auth_method',
      applicationType: 'application_type',
      jwksUri: 'jwks_uri',
      grantTypes: 'grant_types',
      responseTypes: 'response_types',
      requirePKCE: 'require_pkce',
      dpopBoundAccessTokens: 'dpop_bound_access_tokens',
      referenceId: 'reference_id',
    },
  },
  oauthResource: {
    modelName: 'oauth_resource',
    fields: {
      accessTokenTtl: 'access_token_ttl',
      refreshTokenTtl: 'refresh_token_ttl',
      signingAlgorithm: 'signing_algorithm',
      signingKeyId: 'signing_key_id',
      allowedScopes: 'allowed_scopes',
      customClaims: 'custom_claims',
      dpopBoundAccessTokensRequired: 'dpop_bound_access_tokens_required',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      policyVersion: 'policy_version',
    },
  },
  oauthClientResource: {
    modelName: 'oauth_client_resource',
    fields: {
      clientId: 'client_id',
      resourceId: 'resource_id',
      createdAt: 'created_at',
    },
  },
  oauthRefreshToken: {
    modelName: 'oauth_refresh_token',
    fields: {
      clientId: 'client_id',
      sessionId: 'session_id',
      userId: 'user_id',
      referenceId: 'reference_id',
      authorizationCodeId: 'authorization_code_id',
      requestedUserInfoClaims: 'requested_user_info_claims',
      expiresAt: 'expires_at',
      createdAt: 'created_at',
      rotatedAt: 'rotated_at',
      rotationReplayResponse: 'rotation_replay_response',
      rotationReplayExpiresAt: 'rotation_replay_expires_at',
      authTime: 'auth_time',
    },
  },
  oauthAccessToken: {
    modelName: 'oauth_access_token',
    fields: {
      clientId: 'client_id',
      sessionId: 'session_id',
      userId: 'user_id',
      referenceId: 'reference_id',
      authorizationCodeId: 'authorization_code_id',
      requestedUserInfoClaims: 'requested_user_info_claims',
      refreshId: 'refresh_id',
      expiresAt: 'expires_at',
      createdAt: 'created_at',
    },
  },
  oauthConsent: {
    modelName: 'oauth_consent',
    fields: {
      clientId: 'client_id',
      userId: 'user_id',
      referenceId: 'reference_id',
      requestedUserInfoClaims: 'requested_user_info_claims',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
  },
  oauthClientAssertion: {
    modelName: 'oauth_client_assertion',
    fields: {
      expiresAt: 'expires_at',
    },
  },
};

export function createAuth(options: AuthOptions) {
  const { config, pool: authPool } = options;
  const logger = options.logger.child({ module: 'auth' });

  // Public origin of this deployment. In production every surface (SPA, /api,
  // /mcp) is served from the same host behind nginx, so the OAuth issuer and the
  // MCP `resource` audience share that origin. Prefer BETTER_AUTH_URL; fall
  // back to FRONTEND_URL, which equals the public origin in production.
  const publicBaseUrl = resolvePublicBaseUrl(config);

  const auth: Auth = betterAuth({
    database: {
      dialect: new PostgresDialect({ pool: authPool }),
      type: 'postgres',
      // better-auth 1.7 runs sign-up, password reset and user deletion in a
      // transaction when it gets a pg pool. The databaseHooks and
      // onPasswordReset below query authPool directly, so each such request
      // needs a second pool client while the transaction holds the first:
      // concurrent requests exhaust the pool and deadlock. Without
      // transactions, Better Auth writes as it did in 1.6.
      transaction: false,
    },
    basePath: '/api/auth',
    // The public origin where auth is reachable. The OAuth issuer is
    // `${publicBaseUrl}/api/auth` (baseURL plus basePath); it appears in the
    // discovery metadata and in the `iss` of every access token. In every
    // environment the browser talks to auth via the frontend origin, so
    // FRONTEND_URL is the correct fallback when BETTER_AUTH_URL is not set.
    baseURL: publicBaseUrl,
    // The jwt plugin's session-JWT endpoint is not used; access tokens come
    // from /oauth2/token.
    disabledPaths: ['/token'],
    secret: config.BETTER_AUTH_SECRET,
    logger: {
      disabled: config.LOG_LEVEL === 'silent',
    },
    emailAndPassword: {
      enabled: true,
      // Belt and braces behind the route-level gate in routes/auth.ts.
      disableSignUp: config.DISABLE_SIGNUP,
      requireEmailVerification: false,
      autoSignIn: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      password: {
        // Custom verify to support both bcrypt (legacy) and scrypt (Better Auth default)
        async verify({ hash, password }) {
          // bcrypt hashes start with $2b$ or $2a$
          if (hash.startsWith('$2b$') === true || hash.startsWith('$2a$') === true) {
            try {
              return await bcrypt.compare(password, hash);
            } catch {
              return false;
            }
          }
          // For scrypt hashes (Better Auth default for new passwords),
          // use Better Auth's built-in verification
          try {
            const { verifyPassword } = await import('better-auth/crypto');
            return await verifyPassword({ hash, password });
          } catch {
            return false;
          }
        },
      },
      async sendResetPassword({ user, url }, _request) {
        logger.info({ userId: user.id }, 'Password reset requested');
        const mailer = createMailer(config, logger);
        if (mailer === null) {
          logger.warn({ kind: 'password-reset' }, 'SMTP not configured; email not sent');
          // Only log the reset URL in non-production environments
          if (config.ENV !== 'production') {
            logger.debug({ resetUrl: url }, 'Reset URL (dev only)');
          }
          return;
        }
        try {
          await mailer.send(
            user.email,
            'Passwort zurücksetzen / Reset your password',
            [
              'Setze dein Freundebuch-Passwort über diesen Link zurück:',
              url,
              '',
              'Reset your Freundebuch password with this link:',
              url,
              '',
              'Nach dem Zurücksetzen sind alle App-Passwörter und verbundenen KI-Assistenten abgemeldet.',
              'After the reset, all app passwords and connected AI assistants are signed out.',
              '',
              'Wenn du das nicht angefordert hast, ignoriere diese E-Mail.',
              'If you did not request this, ignore this email.',
            ].join('\n'),
          );
        } catch (error) {
          // Swallow: Better Auth answers "forget password" generically so the
          // endpoint cannot be used to probe which addresses exist. A delivery
          // failure is an operator problem, not a caller problem.
          logger.error({ err: error, kind: 'password-reset' }, 'Failed to send reset email');
        }
      },
      // A reset after a suspected compromise must also lock out what the
      // attacker may hold besides the web session: app passwords (CardDAV)
      // and MCP OAuth tokens. Better Auth only revokes web sessions. JWT
      // access tokens cannot be revoked; they expire within 15 minutes, and
      // the MCP server still looks the user up on every request.
      // Errors propagate: the reset must not silently leave credentials alive.
      async onPasswordReset({ user }) {
        await authPool.query(
          `UPDATE auth.app_passwords ap
           SET revoked_at = NOW()
           FROM auth.users u
           WHERE ap.user_id = u.id
             AND u.external_id = $1::uuid
             AND ap.revoked_at IS NULL`,
          [user.id],
        );
        await authPool.query('DELETE FROM auth.oauth_refresh_token WHERE user_id = $1', [user.id]);
        await authPool.query('DELETE FROM auth.oauth_access_token WHERE user_id = $1', [user.id]);
        logger.info(
          { userId: user.id },
          'Revoked app passwords and OAuth tokens after password reset',
        );
      },
    },
    // Verification mail is only offered when SMTP exists; requireEmailVerification
    // stays off deliberately — turning it on would lock out every account that
    // signed up while this instance had no mailer (all of them, historically).
    emailVerification: {
      sendOnSignUp: isMailConfigured(config),
      async sendVerificationEmail({ user, url }, _request) {
        const mailer = createMailer(config, logger);
        if (mailer === null) {
          logger.warn({ kind: 'email-verification' }, 'SMTP not configured; email not sent');
          if (config.ENV !== 'production') {
            logger.debug({ verificationUrl: url }, 'Verification URL (dev only)');
          }
          return;
        }
        try {
          await mailer.send(
            user.email,
            'E-Mail-Adresse bestätigen / Confirm your email address',
            [
              'Bestätige deine E-Mail-Adresse für Freundebuch:',
              url,
              '',
              'Confirm your email address for Freundebuch:',
              url,
            ].join('\n'),
          );
        } catch (error) {
          logger.error(
            { err: error, kind: 'email-verification' },
            'Failed to send verification email',
          );
        }
      },
    },
    account: {
      fields: {
        accountId: 'account_id',
        providerId: 'provider_id',
        userId: 'user_id',
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
        idToken: 'id_token',
        accessTokenExpiresAt: 'access_token_expires_at',
        refreshTokenExpiresAt: 'refresh_token_expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    session: {
      expiresIn: 7 * 24 * 60 * 60, // 7 days
      updateAge: 24 * 60 * 60, // Refresh session every 24 hours
      cookieCache: {
        enabled: true,
        // Revoked sessions stay valid at most 60 s on other devices.
        maxAge: 60,
      },
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
        ipAddress: 'ip_address',
        userAgent: 'user_agent',
        userId: 'user_id',
      },
    },
    user: {
      additionalFields: {
        selfProfileId: {
          type: 'number',
          required: false,
          input: false,
          fieldName: 'self_profile_id',
        },
        preferences: {
          type: 'string',
          required: false,
          input: false,
          fieldName: 'preferences',
        },
      },
      // Email is the account's only human-readable identifier and it is
      // mirrored nowhere else now, but a change still needs the verified
      // two-step flow before it can be enabled.
      changeEmail: {
        enabled: false,
      },
      fields: {
        emailVerified: 'email_verified',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    verification: {
      fields: {
        expiresAt: 'expires_at',
        createdAt: 'created_at',
        updatedAt: 'updated_at',
      },
    },
    plugins: [
      passkey({
        rpID: config.WEBAUTHN_RP_ID ?? 'localhost',
        rpName: 'Freundebuch',
        origin: config.FRONTEND_URL,
        schema: {
          passkey: {
            fields: {
              publicKey: 'public_key',
              userId: 'user_id',
              credentialID: 'credential_id',
              deviceType: 'device_type',
              backedUp: 'backed_up',
              createdAt: 'created_at',
            },
          },
        },
      }),
      jwt({
        // Access tokens are the only JWTs; no session JWT header on get-session.
        disableSettingJwtHeader: true,
        schema: {
          jwks: {
            modelName: 'jwks',
            fields: {
              publicKey: 'public_key',
              privateKey: 'private_key',
              createdAt: 'created_at',
              expiresAt: 'expires_at',
            },
          },
        },
      }),
      mcp({
        // Unauthenticated authorize requests land on the login page; the
        // client plugin resumes the flow after sign-in (oauthProviderClient).
        loginPage: '/auth/login',
        consentPage: '/oauth/consent',
        // RFC 9728/8707 resource: the MCP endpoint's public URL and the `aud`
        // of every access token the MCP server accepts.
        resource: `${publicBaseUrl}/mcp`,
        // claude.ai registers itself without credentials.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        // Native clients (Claude Code, Cursor) register loopback-http callbacks.
        clientRegistrationDefaultApplicationType: 'infer',
        // The MCP server checks JWTs locally and cannot see revocations, so
        // keep the window short; refresh tokens stay revocable.
        accessTokenExpiresIn: 900,
        // A replayed refresh token revokes its family at once (mcp() defaults to 30 s).
        refreshTokenReuseInterval: 0,
        schema: OAUTH_PROVIDER_SCHEMA,
      }),
    ],
    trustedOrigins: [config.FRONTEND_URL],
    rateLimit: {
      ...(config.RATE_LIMIT_ENABLED === false ? { enabled: false } : {}),
      window: 60,
      max: 5,
    },
    databaseHooks: {
      user: {
        create: {
          // Allocate the legacy row first and adopt its UUID as the Better
          // Auth user id, so `auth."user".id = auth.users.external_id` holds
          // from the first write. Better Auth merges `data` from `before` into
          // the create payload and inserts with forceAllowId (see
          // better-auth/dist/db/with-hooks.mjs).
          //
          // Raw pool.query rather than PgTyped: the auth pool runs with
          // search_path=auth while the generated queries assume the main pool's
          // default search_path.
          async before() {
            const {
              rows: [row],
            } = await authPool.query<{ external_id: string }>(
              'INSERT INTO auth.users DEFAULT VALUES RETURNING external_id',
            );
            if (row === undefined) {
              throw new LegacyUserAllocationError();
            }
            return { data: { id: row.external_id } };
          },
        },
        delete: {
          // auth.users is the FK anchor for every domain table, so dropping it
          // cascades the user's friends, encounters and collectives. There is
          // no DB-level FK between the two identity tables to do this for us.
          async after(user: { id: string }) {
            await authPool.query('DELETE FROM auth.users WHERE external_id = $1::uuid', [user.id]);
          },
        },
      },
    },
  });
  return auth;
}
