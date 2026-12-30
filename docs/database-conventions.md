# Database Conventions

The rules live in the tests: [`schema-conventions.test.ts`](../apps/backend/tests/integration/schema-conventions.test.ts) checks the migrated catalog, [`sql-conventions.test.ts`](../apps/backend/tests/sql-conventions.test.ts) checks the query files, and [`sql-tenancy.test.ts`](../apps/backend/tests/sql-tenancy.test.ts) checks that queries are scoped to their owner. Each failure names the offending table or query, and each exemption carries its reason in the test. This document holds only what a test cannot decide.

## Delete behaviour

Choose `ON DELETE` by ownership:

- `CASCADE` for children that the parent owns,
- `RESTRICT` for shared reference data,
- `SET NULL` for optional links.

### Soft and hard deletes

Friends and collectives are soft-deleted (`deleted_at`), so a delete is recoverable and the history that references them (encounters, changes) stays intact. Everything else is hard-deleted.

Soft-deleted rows are not purged automatically. In a personal tool, the undo safety net outweighs the storage cost, and permanent deletion of personal data is an explicit user action, not a timer. A retention policy must state its window and what the user sees.

## Tenancy

Row-level security is not used. The application connects as a single role, so a policy would need `current_setting('app.current_user_id')` on every request and every code path trusted to set it: a second enforcement point that can disagree with the first. Queries scope by owner in SQL instead.

## Identity

`auth."user".id` always equals `auth.users.external_id::text`. `auth.users` is only the integer foreign key anchor of the domain tables. Postgres cannot enforce the equality, so every writer creates both rows together; see [ADR 0003](./decisions/0003-single-identity-anchored-on-auth-users.md).

## Passwords

Better Auth hashes user passwords with scrypt and still verifies legacy bcrypt hashes. App passwords are hashed with bcrypt.

## Dates and instants

Use `DATE` for a day without a time: a birthday, an encounter date, a "met on" date. It has no instant and no zone. Use `TIMESTAMPTZ` for a point in time.

Format a `DATE` value with `formatDateOnly` from [`apps/backend/src/utils/date.ts`](../apps/backend/src/utils/date.ts). node-postgres parses a `DATE` as local midnight, so a UTC conversion returns the previous day east of UTC.

## Length limits

A length limit is optional. When a business rule needs one, express it as a `CHECK` constraint or in the ArkType schema.

## Migrations

- Explain an irreversible `down()` in a comment.
- Never log sensitive data in triggers or migrations.

## PgTyped

After a change to a query or to the schema, regenerate with `aube pgtyped` against a migrated database and commit the output.
