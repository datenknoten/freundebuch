# Architecture

## Overview

Freundebuch is a self-hostable web application for personal relationship management. It helps individuals and families maintain meaningful connections by tracking friends, encounters, and collectives.

This is a personal relationship tool, not a business/sales CRM.

## Technology Stack

| Layer | Technology | Purpose |
|-------|------------|---------|
| Frontend | SvelteKit + Tailwind CSS | Responsive, mobile-first UI |
| Backend | Node.js + Hono | Lightweight RESTful API |
| Auth | Better Auth (+ passkey plugin) | Sessions, passkeys/WebAuthn, app passwords for DAV |
| CalDAV/CardDAV | PHP + SabreDAV | Device sync via open protocols |
| MCP | Node.js + @modelcontextprotocol/server | AI assistant access over Streamable HTTP |
| Database | PostgreSQL + PostGIS + PgTyped | Type-safe spatial queries |
| Shared | TypeScript + ArkType | Cross-app types and runtime validation |
| Package Manager | aube (workspaces) | Monorepo management |
| Code Quality | Biome | Linting + formatting |
| Testing | Vitest + Playwright + PHPUnit | Unit, integration, E2E |
| Migrations | node-pg-migrate | Database schema management |

## Code Patterns

Routes delegate to services, services handle business logic and database access. Sub-resources (addresses, emails, phones, URLs, dates) follow a consistent base pattern across both friends and collectives. The backend and the MCP server each read their configuration in `src/config.ts`. `apps/frontend/src/lib/actions/` holds Svelte DOM actions.

**External integrations:**
- PostGIS for spatial address queries, city lookup and postal-code autocomplete (DACH OSM data)
- OpenStreetMap Overpass API for street/house-number lookups
- Nominatim for geocoding
- Sentry for error tracking

**Infrastructure:**
- Pino for structured logging
- LRU caching for address lookups
- Rate limiting on auth endpoints
- node-cron for scheduled cleanup tasks
- Sharp for image processing

## Database

PostgreSQL with the PostGIS extension. Each domain has its own schema. See [database-conventions.md](./database-conventions.md).

## Standards & Protocols

| Standard | RFC | Purpose |
|----------|-----|---------|
| vCard 4.0 | RFC 6350 | Contact data format |
| iCalendar | RFC 5545 | Calendar/reminder format |
| CardDAV | RFC 6352 | Contact sync protocol |
| CalDAV | RFC 4791 | Calendar sync protocol |
| OAuth 2.1 + PKCE | RFC 6749 / 7636 | Authorization for remote MCP clients |
| Dynamic Client Registration | RFC 7591 | Self-registration of MCP clients (e.g. claude.ai) |
| Protected Resource Metadata | RFC 9728 | MCP authorization-server discovery |

The SabreDAV app provides CardDAV/CalDAV protocol support, allowing friends to sync with standard clients (iOS Contacts, macOS Contacts, DAVx5, Thunderbird, etc.).

The MCP server speaks the [Model Context Protocol](https://modelcontextprotocol.io) over Streamable HTTP, so AI assistants can read and edit friends, notes and encounters, and read circles and collectives. It accepts either an app password via Basic auth or an OAuth 2.1 bearer token; see [decisions/0001](./decisions/0001-better-auth-as-oauth-server-for-mcp.md).

## Deployment

One multi-arch image (amd64 + arm64) in the GitLab container registry, plus a separate PostgreSQL container; see [decisions/0008](./decisions/0008-one-image-from-the-house-components.md). Automated via semantic-release on merge to `main` (GitLab CI).

**Processes in the image, under supervisord:**
- nginx (serves the built frontend and proxies to the other processes)
- Backend (Node.js)
- MCP server (Node.js)
- SabreDAV (PHP-FPM)

**Separate container:**
- PostgreSQL with PostGIS

Nginx also exposes the OAuth discovery metadata at the origin root, since MCP clients probe `/.well-known/*` there. Set `BETTER_AUTH_URL` to the deployment's public HTTPS origin — backend and MCP server must agree on it, or OAuth discovery breaks.

Running your own instance: [self-hosting.md](./self-hosting.md).

## Feature Status

The status of each feature is in the [epic list](../project-management/epics/README.md).
