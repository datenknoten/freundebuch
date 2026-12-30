# Epics Overview

Welcome to the epic planning documents for Freundebuch! Each epic represents a major feature area that we've broken down into bite-sized, manageable phases.

## Epic List

<!-- generated:epic-index:start -->
| Epic | Title | Phase | Priority | Status |
|------|-------|-------|----------|--------|
| [Epic 0](epic-00-done-project-setup.md) | Project Setup & Infrastructure | Pre-MVP (Phase 0) | Critical | Done |
| [Epic 1](epic-01-done-friend-management.md) | Friend Management | MVP (Phase 1) | Critical | Done |
| [Epic 2](epic-02-done-encounter-management.md) | Encounter Management (Begegnungen) | Core Functionality (Phase 2) | High | Done |
| [Epic 3](epic-03-planned-reminder-system.md) | Reminder System | Core Functionality (Phase 2) | High | Planned |
| [Epic 4](epic-04-planned-categorization-organization.md) | Categorization & Organization | MVP (Phase 1) | High | Planned |
| [Epic 5](epic-05-done-multi-user-management.md) | Multi-User Management | MVP (Phase 1) - Single user authentication | High | Done |
| [Epic 6](epic-06-partial-caldav-carddav-interface.md) | CardDAV/CalDAV Interface | Integration & Polish (Phase 3) | High | Partial (6A Done, 6B Planned) |
| [Epic 7](epic-07-planned-import-export.md) | Import/Export | Integration & Polish (Phase 3) | Medium | Planned |
| [Epic 8](epic-08-planned-activity-timeline.md) | Activity Timeline | Core Functionality (Phase 2) | Medium | Planned |
| [Epic 9](epic-09-planned-dashboard-insights.md) | Dashboard & Insights | Phase 2 (Basic), Phase 3 (Extended) | Medium | Planned |
| [Epic 10](epic-10-done-search-functionality.md) | Search Functionality | MVP (Phase 1 - Basic Search) | High | Done |
| [Epic 11](epic-11-planned-custom-fields.md) | Custom Fields | Phase 2 | Low | Planned |
| [Epic 12](epic-12-done-collectives.md) | Collectives | Phase 2 | Medium | Done |
| [Epic 13](epic-13-future-self-service-pages.md) | Self-Service Friend Pages | Phase 4 (Post-MVP) | Low | Future |
| [Epic 14](epic-14-done-subresource-inline-editing.md) | Edit Details Right on the Page | Enhancement | High | Done |
| [Epic 15](epic-15-done-friend-notes.md) | Friend Notes | MVP (Phase 1) | High | Done |
| [Epic 16](epic-16-planned-multi-user-workspaces.md) | Multi-User Workspaces | Phase 2 | Medium | Planned |
| [Epic 17](epic-17-planned-advanced-search.md) | Advanced Search | Phase 2 | Medium | Planned |
| [Epic 18](epic-18-partial-better-auth-migration.md) | Better Auth Migration | Phase 1.5 (Post-MVP Enhancement) | High | Partial (Better Auth with passkeys live; legacy auth tables pending removal) |
<!-- generated:epic-index:end -->

## Epic Dependencies

```mermaid
graph TD
    E0[Epic 0: Project Setup ✅] --> E1[Epic 1: Friend Management ✅]
    E0 --> E4[Epic 4: Categorization]
    E0 --> E5[Epic 5: Multi-User Auth ✅]
    E0 --> E10[Epic 10: Search ✅]
    E1 --> E2[Epic 2: Encounter Management ✅]
    E1 --> E4
    E1 --> E10
    E1 --> E11[Epic 11: Custom Fields]
    E1 --> E12[Epic 12: Collectives ✅]
    E1 --> E15[Epic 15: Friend Notes ✅]
    E2 --> E3[Epic 3: Reminders]
    E2 --> E8[Epic 8: Timeline]
    E2 --> E9[Epic 9: Dashboard]
    E3 --> E9
    E1 --> E6[Epic 6: CalDAV/CardDAV 🔶]
    E1 --> E7[Epic 7: Import/Export]
    E4 --> E10
    E4 --> E17[Epic 17: Advanced Search]
    E10 --> E17
    E1 --> E13[Epic 13: Self-Service Pages]
    E5 --> E13
    E5 --> E16[Epic 16: Multi-User Workspaces]
    E5 --> E18[Epic 18: Better Auth Migration 🔶]
    E18 --> E16
    E1 --> E14[Epic 14: Inline Editing ✅]
```
