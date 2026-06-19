# @b2b/web

Next.js 14 (App Router, TypeScript) app for the B2B Itinerary Builder.
Single-app topology (PLAN.md gate D3): Route Handlers + Server Components call a
`server/services/*` layer; no separate API process.

## Layout

```
app/
  layout.tsx           root layout
  page.tsx             sample priced itinerary (Server Component)
  api/price/route.ts   POST /api/price -> pricing service
server/
  services/
    pricing-service.ts wraps @b2b/pricing (future: VoyagerX rule loader)
```

## Run (from repo root)

```bash
npm run build -w @b2b/pricing   # build the pricing package first (web imports its dist)
npm run dev   -w @b2b/web        # http://localhost:3000
```

`POST /api/price` accepts a `PricingInput` JSON body and returns a `PricingResult`.

## Auth + persistence

Set `AUTH_SECRET` and `DATABASE_URL`, then seed a login and run:

```bash
npm run build -w @b2b/db
DATABASE_URL=postgres://app:pass@localhost:5432/itinerary npm run seed   # creates a demo tenant + user
DATABASE_URL=... AUTH_SECRET=$(openssl rand -hex 32) npm run dev -w @b2b/web
```

Sign in at `/login`. The session is an HMAC-signed httpOnly cookie; the tenant id
comes from the verified session and scopes every DB query (`withTenant`) — the
client never sends a tenant id. "Save & publish" in the builder persists the
itinerary and a proposal, and returns a public `/p/<token>` link.

## Notes

- Net cost and markup are computed server-side and must never reach a client-facing
  proposal — only sell prices do (PLAN.md auto-decision #6).
- Provider search is still a stub (Ferryhopper/CyberHub API access pending).
