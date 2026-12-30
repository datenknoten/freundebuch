# Backend

- `src/lib/auth.ts` and `src/services/external/postgis-address.client.ts` run raw SQL on purpose: Better Auth owns its pool, and the PostGIS client queries the imported geodata. The services have no raw SQL: their queries live in `src/models/queries/*.sql`.
- `auth."user".id` equals `auth.users.external_id`. Read [ADR 0003](../../docs/decisions/0003-single-identity-anchored-on-auth-users.md) before you change identity code.
- Resources answer bare, lists answer `{ data, pagination }`, acknowledgements answer `{ success: true }`.
