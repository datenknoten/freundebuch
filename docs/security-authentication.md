# Authentication & Credential Security

## Overview

Freundebuch has three independent credential systems:

1. **Web app sessions** — handled by [Better Auth](https://www.better-auth.com/) (email/password and passkeys)
2. **App passwords** — per-device passwords for CalDAV/CardDAV clients, managed by our own code
3. **OAuth 2.1 access tokens** — for remote MCP clients, issued by Better Auth's `mcp()` provider

This document describes how each one stores and verifies credentials.

> **History:** Before the Better Auth migration (Epic 18), Freundebuch had a hand-rolled session system that stored SHA-256 hashes of random tokens in `auth.sessions.token_hash`. That code has been removed. The legacy `users`, `sessions`, and `password_reset_tokens` tables still exist in the `auth` schema for foreign-key compatibility and will be dropped by a follow-up migration (see `project-management/issues/remove-legacy-authentication-tables-and-code.md`).

## Web App Sessions (Better Auth)

Better Auth (with the `@better-auth/passkey` plugin) owns the login flow end to end:

- **Tables:** `auth.user`, `auth.session`, `auth.account`, `auth.verification`, `auth.passkey`. These follow Better Auth's conventions (singular names, `TEXT` primary keys) rather than our usual database conventions — see the exception note in [database-conventions.md](./database-conventions.md).
- **Passwords:** account passwords are hashed by Better Auth before storage.
- **Passkeys:** WebAuthn credentials are public keys — there is no secret to leak server-side.
- **Sessions:** session tokens are issued as HTTP cookies and validated by Better Auth on each request.

The Better Auth instance is configured in `apps/backend/src/lib/auth.ts`.

## App Passwords (CalDAV/CardDAV)

DAV clients can't do cookie-based login, so each device gets its own app-specific password. Implementation lives in `apps/backend/src/services/app-passwords.service.ts`, with storage in `auth.app_passwords`.

### Creation

1. Generate a cryptographically random password: `crypto.randomBytes(24)` encoded as base64url
2. Format it for humans in dash-separated chunks (`xxxx-xxxx-…`) — shown to the user **exactly once**
3. Store:
   - `password_hash` — a **bcrypt** hash of the raw password
   - `password_prefix` — `left(sha256(<first 8 characters of the raw password>), 16 hex chars)`, an indexed lookup key. The plaintext prefix is *not* stored: a database dump would otherwise hand out a third of the secret plus an offline oracle for confirming guesses. The create response returns the raw prefix once (alongside the password); the list endpoint never returns it.
4. The plaintext password is never stored and cannot be retrieved later

### Verification

1. The DAV client sends the password via HTTP Basic Auth
2. The server strips the display formatting, hashes the first 8 characters the same way, then looks up candidate rows by `password_prefix` (SabreDAV computes the key with `substr(hash('sha256', $prefix), 0, 16)`)
3. Each candidate is checked with `bcrypt.compare`
4. Rejections that have no candidate to check (unknown email, no prefix match) still compare against a module-level dummy hash, so every failure costs one bcrypt round and response time does not reveal which addresses have app passwords
5. On success, `last_used_at` is updated

### Why bcrypt here (but not for the old session tokens)?

App passwords are long random values, so SHA-256 would technically suffice — but unlike per-request session validation, DAV authentication is comparatively infrequent, so bcrypt's cost is affordable and buys defense in depth. The prefix index keeps lookups fast: bcrypt only runs against the handful of rows sharing the same (hashed) 8-character prefix.

### Limits

- Maximum number of app passwords per user is enforced at creation time
- Each app password can be revoked individually without affecting other devices

## OAuth 2.1 Access Tokens (MCP)

Remote MCP clients such as claude.ai cannot be handed an app password — the [MCP Authorization spec](https://modelcontextprotocol.io/specification/basic/authorization) has them discover an authorization server and obtain a token instead. The backend's Better Auth instance plays that role via the `mcp()` plugin of `@better-auth/mcp`, which builds on `@better-auth/oauth-provider` and the `jwt()` plugin; see [ADR 0001](./decisions/0001-better-auth-as-oauth-server-for-mcp.md) for why.

- **Tables:** `auth.oauth_client` (registered clients), `auth.oauth_refresh_token`, `auth.oauth_access_token` (opaque tokens only), `auth.oauth_consent`, plus `auth.oauth_resource`, `auth.oauth_client_resource`, `auth.oauth_client_assertion` and `auth.jwks` (signing keys). Like the other Better Auth tables these use the plugin's model names, remapped to snake_case columns (migration `1797151461443_replace-oauth-tables-for-oauth-provider`).
- **Storage:** refresh tokens, opaque access tokens and client secrets are stored as base64url SHA-256 by Better Auth itself. The private signing keys in `auth.jwks` are encrypted with `BETTER_AUTH_SECRET`.
- **Tokens:** access tokens are EdDSA-signed JWTs (`typ: at+jwt`) with `aud` = `${BETTER_AUTH_URL}/mcp`, valid for 15 minutes. A request that names no `resource` gets an opaque token instead, which the MCP server rejects. Refresh tokens come with the `offline_access` scope and rotate on every use; replaying a rotated refresh token answers `invalid_grant` and revokes the whole token family.
- **Registration:** clients register themselves without credentials (RFC 7591 Dynamic Client Registration) — claude.ai's client ID field is optional, so this is the primary path. Clients with loopback `http:` or custom-scheme redirect URIs count as native clients; all other redirect URIs must use `https:`.
- **Authorization:** OAuth 2.1 with PKCE required. An unauthenticated authorize request lands on the normal login page with a signed copy of the authorize query; the sign-in request sends it back (`oauthProviderClient()` in the frontend), and Better Auth answers with the next URL of the flow. The user then approves the client on `/oauth/consent`, and the grant is recorded in `auth.oauth_consent`. The consent screen shows the host of the signed `redirect_uri`. Better Auth skips the consent screen only when the stored consent covers every requested scope.
- **Password reset:** the reset deletes the user's refresh tokens and opaque access tokens. Issued JWT access tokens stay valid until they expire, at most 15 minutes later.
- **Endpoints:** `/api/auth/oauth2/*`, with discovery metadata at `/api/auth/.well-known/*`. Better Auth also answers `/.well-known/oauth-protected-resource(/mcp)` and `/.well-known/oauth-authorization-server/api/auth` at the origin root; nginx passes these through and maps the two plain root documents onto `/api/auth/.well-known/*`.
- **Verification:** the MCP server is the resource server. It verifies the JWT locally against the keys in `auth.jwks` (signature, issuer `${BETTER_AUTH_URL}/api/auth`, audience, `typ`, expiry) and then looks the subject up in `auth."user"`. It does not see revocations; the 15-minute lifetime bounds that window.

### Scheme dispatch

The MCP server decides on the `Authorization` header's scheme: `Bearer` goes through OAuth validation, `Basic` through app-password verification. A rejected request gets a `WWW-Authenticate` challenge matching the scheme it presented, so an OAuth client restarts discovery rather than being pushed into Basic auth. Basic-auth clients send credentials proactively and never see the Bearer challenge.

### Issuer configuration

`BETTER_AUTH_URL` is the deployment's public origin. The OAuth issuer is `${BETTER_AUTH_URL}/api/auth`, and `${BETTER_AUTH_URL}/mcp` is the RFC 9728 `resource` and the access-token audience. Backend and MCP server must be given the same value and the same database, or token verification and discovery fail. They also need the same `BETTER_AUTH_SECRET`: either service creates the first signing key in `auth.jwks` and encrypts its private key with its own secret, so with different secrets the backend cannot sign access tokens. When unset it falls back to `FRONTEND_URL`, which is correct for local development.

## Security Properties

1. **Database breach protection** — neither Better Auth password hashes nor bcrypt app-password hashes can be reversed into working credentials
2. **Passkey phishing resistance** — WebAuthn credentials are origin-bound and never leave the authenticator
3. **Per-device revocation** — losing a phone means revoking one app password, not rotating your account password
4. **One-time display** — app passwords are shown once at creation and only identified by name and prefix afterwards
5. **No credential sharing with AI clients** — an MCP connector holds a scoped, expiring OAuth token, never your password

### Accepted risks

- **Sign-up enumeration.** Sign-up tells whether an email address already has an account (422 `USER_ALREADY_EXISTS`). To close this, sign-in would need a verified email address, which locks out every account created while the instance had no SMTP. Mitigations: per-IP rate limits (the nginx zone on the `/api/auth/` credential paths and Better Auth's own limiter) and the default that closes registration after the first account (`ALLOW_SIGNUP=false`).
- **Unrevocable MCP access tokens.** The MCP server checks access tokens locally and does not see a revocation, a password reset or a deleted client. A token stays valid until it expires, at most 15 minutes. Refresh tokens are revocable, and the user lookup on every request rejects a deleted account at once.

## References

- [Better Auth documentation](https://www.better-auth.com/docs)
- [OWASP Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)
- [WebAuthn (W3C)](https://www.w3.org/TR/webauthn-2/)
- [MCP Authorization specification](https://modelcontextprotocol.io/specification/basic/authorization)
- [ADR 0001 — Better Auth as the OAuth 2.1 authorization server for MCP](./decisions/0001-better-auth-as-oauth-server-for-mcp.md)
