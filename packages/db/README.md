# @b2b/db

Multi-tenant persistence for the B2B Itinerary Builder: PostgreSQL with
row-level security enforced from M0 (PLAN.md auto-decision #1).

## Model

- **Tenant isolation via RLS.** Every tenant table has `FORCE ROW LEVEL SECURITY`
  and a policy keyed on `current_setting('app.tenant_id')`. No tenant context →
  zero rows (fail closed).
- **`withTenant(tenantId, fn)`** runs a transaction that does
  `SET LOCAL ROLE app_authenticated` + sets `app.tenant_id`. RLS applies because
  the role is **not** a superuser.
- **`withAdmin(fn)`** runs privileged work (migrations, tenant provisioning).
- **Public proposals** are read via `getPublicProposal(tokenHash)`, which calls a
  `SECURITY DEFINER` function — the only path that bypasses RLS, and it returns
  only the leak-free payload for a live, non-revoked, non-expired token (#4).
- **Money** is integer minor units (`bigint`, #2). **Optimistic concurrency** via
  an itinerary `version` column (#9).

## Production setup (critical)

RLS is bypassed for superusers. The app's database user **must be a non-superuser**
and a member of `app_authenticated`:

```sql
CREATE ROLE app LOGIN PASSWORD '…';      -- NOT superuser
GRANT app_authenticated TO app;          -- so SET ROLE app_authenticated works
```

Run migrations as a privileged role (superuser or owner) so the
`get_public_proposal` function is owned by a role that bypasses RLS.

## Usage

```ts
import { createPgDb, createTenant, createItinerary } from '@b2b/db';

const db = createPgDb(process.env.DATABASE_URL!);
await db.migrate();
const tenantId = await db.withAdmin((x) => createTenant(x, 'Aegean DMC'));
const id = await db.withTenant(tenantId, (x) => createItinerary(x, { /* … */ }));
```

## Tests

Integration tests run against [PGlite](https://pglite.dev) (in-process Postgres) —
no external database needed. They prove RLS blocks cross-tenant access, optimistic
concurrency, and the hashed-token public flow (live / unknown / expired / revoked).

```bash
npm test -w @b2b/db
```
