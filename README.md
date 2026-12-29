# Freundebuch

A self-hosted personal CRM: a digital friendship book for adults. Keep what you know about the people in your life — how you met, birthdays, what you talked about last time — next to their contact data, and sync the contacts to your phone over CardDAV.

I started Freundebuch after using Monica, because its CardDAV sync kept duplicating contacts on my iPhone ([monicahq/monica#6073](https://github.com/monicahq/monica/issues/6073)). Reliable two-way sync with Apple Contacts is a core requirement here.

![Friend list](docs/images/friends.png)

## Features

- **A page per person** — birthdays and anniversaries, how and where you met, employment history, addresses, social profiles, notes and a photo.
- **Encounters** — log whom you met, when and what happened; every friend page shows when you last met.
- **Circles and collectives** — tag friends with circles, and model families, companies and clubs as collectives. When you add a member with a role, Freundebuch creates the relationships to the other members.
- **CardDAV sync** — two-way contact sync with iOS and macOS Contacts or any other CardDAV client, with one app password per device.
- **Birthday digest** — a daily message about upcoming birthdays and anniversaries through Telegram, Matrix or Discord.
- **Passkeys** — sign in with a passkey or a password.
- **MCP server** — let Claude or another MCP client read and edit your data (OAuth 2.1 or app password).
- **Keyboard first** — search, open and edit with keyboard shortcuts on the desktop.
- **Several accounts** — each account on an instance has its own, separate address book.
- **English and German** user interface.

## Try the demo

Public demo: [demo.freundebuch.datenknoten.me](https://demo.freundebuch.datenknoten.me)

- **Email:** `demo@example.com`
- **Password:** `DemoPassword123!`

All demo data resets every day at 06:00 UTC. Account settings, notification channels and photo uploads are disabled on the demo.

## Screenshots

| Friend page | Encounters |
|---|---|
| ![Friend page](docs/images/friend-page.png) | ![Encounters](docs/images/encounters.png) |

## Self-hosting

You need Docker with Compose v2, a domain, and a reverse proxy that terminates HTTPS (passkeys need HTTPS).

```bash
mkdir freundebuch && cd freundebuch
curl -fsSLO https://gitlab.com/datenknoten/freundebuch/-/raw/main/docker-compose.prod.yml
curl -fsSL -o .env https://gitlab.com/datenknoten/freundebuch/-/raw/main/.env.production.example
# Edit .env: PUBLIC_HOST, WEBAUTHN_RP_ID, POSTGRES_PASSWORD, BETTER_AUTH_SECRET
docker compose -f docker-compose.prod.yml up -d
```

Point your reverse proxy at `127.0.0.1:8080` and open your domain. The first account can register. After that, registration closes, unless you set `ALLOW_SIGNUP=true`.

Images: amd64 and arm64, on `registry.gitlab.com/datenknoten/freundebuch`, signed with Sigstore and with an SBOM. There is also a single-container image. The [self-hosting guide](docs/self-hosting.md) covers configuration, Traefik, the all-in-one image, backups and upgrades.

## What it does not do (yet)

- **No "you have not talked to X for a while" reminders.** Planned ([epic 3](project-management/epics/epic-03-planned-reminder-system.md)); today you get the birthday digest.
- **No CalDAV birthday calendar.** Planned ([epic 6](project-management/epics/epic-06-partial-caldav-carddav-interface.md)).
- **No file import or full export.** Contacts move in and out through CardDAV; back up the database with `pg_dump` and the uploads volume ([Backups](docs/self-hosting.md#backups)) ([epic 7](project-management/epics/epic-07-planned-import-export.md)).
- **No shared address book between accounts.** Planned ([epic 16](project-management/epics/epic-16-planned-multi-user-workspaces.md)).
- **No OIDC or SSO login.**
- **Only English and German.**

## External services

- Address search and geocoding use the public OpenStreetMap Nominatim and Overpass APIs. With [imported OpenStreetMap data](docs/postgis-address-autocomplete.md), the backend asks its own database first for addresses in Germany, Austria and Switzerland. Other addresses, and addresses that the local data does not find, still go to the public APIs.
- The browser loads map tiles directly from the OpenStreetMap tile servers (`tile.openstreetmap.org`) when a page shows a map.
- A notification channel that a user adds sends the birthday digest to that service (Telegram, Matrix or Discord).
- Error reporting to Sentry is off. It starts only when the operator sets `SENTRY_DSN` (backend) or `SENTRY_TUNNEL_DSN` (browser).
- There is no other telemetry.

## Version numbers

Releases come from semantic-release on every merge to `main`. A new major version marks a breaking change. Often it affects only the MCP tool API or the OAuth endpoints for AI clients. [CHANGELOG.md](CHANGELOG.md) lists what changed and the upgrade steps. Pin `VERSION` in `.env`, so that you choose when to upgrade.

## How this is built

Freundebuch is a one-person project by Tim Schumacher. A large part of the code was written with AI coding assistants, mainly Claude Code; many of these commits carry a `Co-Authored-By` trailer. Every change runs through CI: Biome lint, strict TypeScript type checks, unit and integration tests against PostgreSQL, PHP tests for the CardDAV server, pgtyped drift and migration checks, and dependency audits. The maintainer runs the same images for his own address book.

## Development

```bash
# Prerequisites: Docker and mise (https://mise.jdx.dev)
mise install
aube install
mise run docker:up
aube migrate
aube dev
```

Frontend at `http://localhost:5173`, backend at `http://localhost:3000`. See [docs/development.md](docs/development.md) and the [architecture overview](docs/architecture.md); more documents are listed in [docs/README.md](docs/README.md).

## Contributing

Development happens on GitLab: <https://gitlab.com/datenknoten/freundebuch>. Issues and merge requests live there; the GitHub repository is a read-only mirror. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Security

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities.

## License

[AGPL-3.0-only](LICENSE.md), with an additional permission under section 7: programs that use Freundebuch only through its interfaces (HTTP API, MCP server, CardDAV/CalDAV, vCard and iCalendar) can use any license, including a proprietary one. Contributors sign the [Contributor License Agreement](CLA.md) once, in their first merge request.
