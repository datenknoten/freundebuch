import { passkey } from '@better-auth/passkey';
import bcrypt from 'bcrypt';
import { betterAuth } from 'better-auth';
import { mcp } from 'better-auth/plugins';
import type pg from 'pg';
import type { Logger } from 'pino';
import type { Config } from '../config.js';
import { LegacyUserAllocationError } from '../errors/legacy-user-allocation.error.js';
import { createMailer, type MailConfig } from '../services/mailer.js';
import { isMailConfigured } from '../utils/is-mail-configured.js';
import { oauthSecretHashing } from './oauth-secret-hashing.js';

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

/** The OAuth access token getMcpSession resolves; it rejects expired tokens. */
export interface McpSession {
  userId: string;
  accessTokenExpiresAt: Date;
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
    getMcpSession(context: HeadersContext): Promise<McpSession | null>;
  };
}

export function createAuth(options: AuthOptions) {
  const { config, pool: authPool } = options;
  const logger = options.logger.child({ module: 'auth' });

  // Public origin of this deployment. In production every surface (SPA, /api,
  // /mcp) is served from the same host behind nginx, so the OAuth issuer and the
  // MCP `resource` audience share that origin. Prefer BETTER_AUTH_URL; fall
  // back to FRONTEND_URL, which equals the public origin in production.
  const publicBaseUrl = config.BETTER_AUTH_URL ?? config.FRONTEND_URL;

  const auth: Auth = betterAuth({
    database: authPool,
    basePath: '/api/auth',
    // The public origin where auth is reachable. Required for the OAuth/MCP
    // provider: the discovery metadata's `issuer` is derived from it, and the
    // provider throws `invalid_issuer` when unset. In every environment the
    // browser talks to auth via the frontend origin, so FRONTEND_URL is the
    // correct fallback when BETTER_AUTH_URL is not explicitly set.
    baseURL: publicBaseUrl,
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
      // and MCP OAuth tokens. Better Auth only revokes web sessions.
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
      // OAuth 2.1 authorization server for the MCP server, so clients like
      // claude.ai can connect via the MCP Authorization spec (OAuth + PKCE +
      // Dynamic Client Registration). Endpoints are exposed under
      // /api/auth/oauth2/* and the discovery metadata under
      // /api/auth/.well-known/*. Token validation happens in the mcp-server via
      // getMcpSession against the shared `auth` schema.
      mcp({
        // Unauthenticated authorize requests are sent here; the login form then
        // redirects back to the original authorize URL (see login-form.svelte).
        loginPage: '/auth/login',
        // RFC 9728 resource audience — the MCP endpoint's public URL.
        resource: `${publicBaseUrl}/mcp`,
        oidcConfig: {
          // The mcp plugin injects `loginPage` from the top-level option, but
          // OIDCOptions requires it at the type level — keep them in sync.
          loginPage: '/auth/login',
          // claude.ai registers itself dynamically (its Client ID field is
          // optional), so DCR is the primary path.
          allowDynamicClientRegistration: true,
          // OAuth 2.1 requires PKCE.
          requirePKCE: true,
          // Custom consent screen (SvelteKit route).
          consentPage: '/oauth/consent',
          // The oidc-provider tables default to camelCase model/column names;
          // map them to the snake_case tables created by the migration so the
          // plugin reads/writes the right columns (mirrors the account/session
          // field overrides above).
          schema: {
            oauthApplication: {
              modelName: 'oauth_application',
              fields: {
                clientId: 'client_id',
                clientSecret: 'client_secret',
                redirectUrls: 'redirect_urls',
                userId: 'user_id',
                createdAt: 'created_at',
                updatedAt: 'updated_at',
              },
            },
            oauthAccessToken: {
              modelName: 'oauth_access_token',
              fields: {
                accessToken: 'access_token',
                refreshToken: 'refresh_token',
                accessTokenExpiresAt: 'access_token_expires_at',
                refreshTokenExpiresAt: 'refresh_token_expires_at',
                clientId: 'client_id',
                userId: 'user_id',
                createdAt: 'created_at',
                updatedAt: 'updated_at',
              },
            },
            oauthConsent: {
              modelName: 'oauth_consent',
              fields: {
                clientId: 'client_id',
                userId: 'user_id',
                consentGiven: 'consent_given',
                createdAt: 'created_at',
                updatedAt: 'updated_at',
              },
            },
          },
        },
      }),
      // Must come after mcp(): it wraps the database adapter that the MCP
      // endpoints read, so tokens and client secrets are stored hashed.
      oauthSecretHashing(),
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
