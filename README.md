# B2B Itinerary Builder

Monorepo for the B2B Itinerary Builder — a tool for DMCs (using VoyagerX) to
assemble, price, and propose multi-day travel itineraries. Architecture and the
reviewed plan live in [`docs/PLAN.md`](docs/PLAN.md).

## Layout

```
packages/   shared, framework-agnostic packages
  pricing/  @b2b/pricing — M1 pricing engine (pure, deterministic, no I/O)
apps/       deployable apps (Next.js app — to come)
```

## Workspace commands (from the repo root)

```bash
npm install          # install all workspaces (single lockfile)
npm test             # run every workspace's tests (+ coverage gates)
npm run typecheck    # typecheck all workspaces
npm run build        # build all workspaces
```

Target a single workspace with `-w`, e.g. `npm test -w @b2b/pricing`.

## CI

`.github/workflows/ci.yml` runs `npm ci` → build → typecheck → test on every push
and PR (Node 20). No database service is needed — `@b2b/db` tests run against
in-process PGlite.

## Status

- `@b2b/pricing` (M1) — done: 100% coverage, deterministic markup composition.
- Next milestones (Ferryhopper / CyberHub adapters, builder UI, proposals) are
  gated on external API access + the VoyagerX integration spec. See
  `docs/PLAN.md` → GSTACK REVIEW REPORT.

Requires Node >= 20.
