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

## Notes

- Net cost and markup are computed server-side and must never reach a client-facing
  proposal — only sell prices do (PLAN.md auto-decision #6).
- Real auth, multi-tenancy/RLS, provider search, and proposals are upcoming milestones.
