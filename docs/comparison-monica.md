# Comparison: Freundebuch vs. Monica

**Version:** 1.2
**Date:** 28.12.2026
**Status:** Active

---

## 1. Why This Document Exists

[Monica](https://github.com/monicahq/monica) is the best-known open-source personal CRM and occupies the same space as Freundebuch. Knowing where we're ahead, where we're behind, and where we're simply different helps us prioritize the roadmap and explain to potential users why Freundebuch exists at all.

This is a living document - update it when either project ships something significant.

---

## 2. Monica at a Glance

Monica is a PHP/Laravel + Vue application backed by MySQL (SQLite and PostgreSQL also work), licensed under AGPL-3.0 - same license as us. It's self-hostable via Docker for free, with a hosted SaaS option at $9/month.

The crucial context: **when Freundebuch started, Monica had stopped moving. In late 2026 its development resumed.**

- **Monica v4** - the original app, stable and feature-rich. Its last release is v4.1.2 (May 2024), and it is still the "latest" stable release.
- **Monica v5 "Chandler"** - a from-scratch rewrite, in beta since June 2023. Its last tag is v5.0.0-beta.5 (April 2025).
- **Monica v6** - since November 2026 the project ships a new major line as previews: v6.0.0-preview.1 (24 Nov 2026) to v6.0.0-preview.3 (20 Dec 2026), with commits almost daily.

The first version of this comparison (June 2026) called Monica **effectively dormant**, and that was true at the time: the last commit to `main` was August 30, 2025, there was no announcement and no new maintainer, and the hosted SaaS at monicahq.com stayed live. The resumed development changes that picture; this section was revised on 28 Dec 2026 to reflect it.

**Why Freundebuch exists: CardDAV sync with iOS.** The main reason to start Freundebuch was a Monica bug, not Monica's activity level. With Monica's CardDAV, iOS shows contacts several times, and every edit on the phone adds another copy ([monicahq/monica#6073](https://github.com/monicahq/monica/issues/6073), opened March 2022 against v3.7.0). The workaround in the thread was to turn the contacts account off and on in iOS, and it did not help everyone. In March 2026 a user posted a root-cause analysis and an unofficial patch for v4.1.2 in the same thread. In November 2026 the maintainers closed the issue as "not planned", because v4 no longer receives active development. Freundebuch treats reliable two-way sync with Apple Contacts as a core requirement: its CardDAV server handles Apple's grouped properties, labels, group cards and inline photos, and its tests cover these cases.

There was no automated migration path from v4 to v5. v6 has one: it [imports a Monica 4 export](https://github.com/monicahq/monica/blob/main/docs/portal/en/2-start-here/5-move-from-monica-classic.md).

The tables below compare against v4 and v5. A row mentions v6 only where the previews change the picture; the previews were not tested.

Sources (all re-verified 2026-12-28): [project update (#6626)](https://github.com/monicahq/monica/issues/6626), [v4 vs v5 discussion (#7321)](https://github.com/monicahq/monica/discussions/7321), [product docs](https://my.monicahq.com/docs), [releases](https://github.com/monicahq/monica/releases), [commit history](https://github.com/monicahq/monica/commits/main), [pricing](https://www.monicahq.com/en/pricing/), [v6 previews](https://github.com/monicahq/monica/releases).

---

## 3. Where Freundebuch Is Ahead

| Area | Freundebuch | Monica |
|---|---|---|
| **Collectives with auto-relationships** | Adding a member to a family, company, or club with a role automatically creates relationships to the other members based on type-specific rules | Manual relationship linking only - no equivalent concept |
| **CardDAV sync depth** | vCard 4.0 with custom extensions for met info, interests, and social profiles; per-device app passwords; explicit handling and tests for Apple Contacts formats | CardDAV exists, but iOS duplicates contacts on every phone-side edit ([#6073](https://github.com/monicahq/monica/issues/6073), closed as "not planned" for v4 in Nov 2026); not compared again against the v6 previews |
| **Met info as first-class data** | How/where/when/context of meeting someone, synced via vCard | A shallower "how you met" field |
| **Professional history** | Full employment history as a sub-resource (positions, companies, dates) | A job title and company snapshot |
| **Geospatial features** | PostGIS-backed address autocomplete (OpenStreetMap/Overpass), maps via Leaflet | Plain address strings |
| **AI integration** | Built-in MCP server for AI assistant access | No built-in AI in v4 and v5; the v6 previews add an [MCP server](https://github.com/monicahq/monica#main-features), and monicahq.com offers official Claude and ChatGPT plugins |
| **Development momentum** | Weekly releases, semantic-release automation, strict TypeScript, type-safe SQL via PgTyped | Active again since late 2026 (v6 previews), but no stable release since May 2024 |
| **No version schism** | One codebase with continuous migrations | v4 stable, v5 never left beta, v6 in preview |

---

## 4. Where Monica Is Ahead (Our Gaps)

Everything in this list is something Monica shipped years ago and we have only planned - or not planned at all.

| Feature | Monica | Freundebuch status |
|---|---|---|
| **Reminders & stay-in-touch** | Set a contact frequency per person, get reminded automatically; logging a call resets the timer | Epic 3, not started. **Our most critical gap** - without it we're an address book with history, not a relationship tool |
| **Journal / diary** | Chandler's flagship feature - entries tag contacts and build a life timeline | No equivalent planned (deliberate, see §6) |
| **Gift tracking** | Gifts given or planned, with status | Only "gift" as an encounter type |
| **Debt tracking** | Money owed or lent per contact | No equivalent |
| **Tasks per contact** | Shipped | No equivalent |
| **Life events timeline** | Shipped (v4), being rebuilt in v5 | Partial overlap with Epic 8 (Activity Timeline), not started |
| **Pets & food preferences** | Small but well-loved fields | No equivalent |
| **Import/export** | vCard import/export, documented REST API | Epic 7, not started |
| **Vaults (v5)** | Private data containers shareable per-vault; even account admins can't see vaults they're not a member of | Epic 16 (Multi-User Workspaces) is similar but planned; theirs is shipped (in beta) |
| **Hosted SaaS** | $9/month for people who don't want to self-host | Self-host only (hosted version is a stated goal in [concept.md](./concept.md)) |
| **Maturity & community** | Around since 2017, large ecosystem, extensive docs and third-party guides | Young project |

---

## 5. Different, Not Better or Worse

- **Philosophy:** Freundebuch leans into the warm German "Freundebuch" tradition - encounters are first-class history objects and the language is personal ("Friend", "Circle", "Collective"). Monica v5 is repositioning toward "documenting your life" with the journal at the center.
- **License:** Both AGPL-3.0.
- **Database:** PostgreSQL + PostGIS vs. MySQL-primary.
- **Authentication:** Both support WebAuthn. Freundebuch signs in with passkeys through Better Auth and gives each CardDAV device its own app password. Monica v4 ships WebAuthn support, the v5 betas offer sign-in with a security key, and the v6 previews document [passkeys](https://github.com/monicahq/monica/blob/main/docs/portal/en/10-your-account-and-security/4-sign-in-with-a-passkey.md).
- **Localization:** We ship German and English; Monica supports more languages.
- **Frontend:** SvelteKit with SSR vs. Vue + Inertia.js.

---

## 6. Strategic Takeaways

1. **Close the reminders gap first.** Stay-in-touch reminders are the feature that turns an address book into a relationship tool, and the feature Monica users will expect on day one. Epic 3 should be high priority.
2. **The migration opening is narrower than in mid-2026.** Monica v4 users still have no stable successor, but v6 is in active preview and already imports v4 exports. vCard import (Epic 7) plus a Monica importer is still the strongest acquisition lever, but the window is closing.
3. **Don't chase the journal.** Chandler bet on journaling, which drifts toward diary-app territory. Our encounter model plus collectives is a more distinct position.
4. **Lead with collectives.** Nothing in Monica auto-derives relationships from group membership. It's our clearest differentiator and worth featuring prominently in any "why Freundebuch" messaging.
5. **Self-service friend pages (Epic 13) stay unique.** Monica has nothing comparable - friends filling in their own pages fits the Freundebuch tradition perfectly and no competitor offers it.
