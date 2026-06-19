# @b2b/pricing — M1 Pricing Engine

Pure, deterministic, framework-agnostic pricing for the B2B Itinerary Builder.
No I/O, no clock, no randomness. Same input → same output.

```ts
import { priceItinerary } from '@b2b/pricing';

const result = priceItinerary({
  currency: 'EUR',
  items: [{ id: 'i1', type: 'transport', netCost: { amount: 10000, currency: 'EUR' } }],
  markupRules: [{ id: 'r1', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' }],
  party: { adults: 2, children: 0, infants: 0 },
  // compositionMode: 'sequential', // agent preference; default 'sequential'
});
// result.items[0].sell === { amount: 11500, currency: 'EUR' }
```

## Contract

- **Money** is always integer **minor units** (cents) + currency. No floats anywhere.
- **Markup rules**: `percent` (integer basis points, 1200 = 12%) or `flat` (minor units).
  `scope` is `transport | accommodation | activity | global`.
- **Composition** (`compositionMode`, agent preference, default `sequential`):
  - `sequential` — rules apply in priority order on the running subtotal.
  - `flat` — each percent applies to net; contributions sum.
- **Rounding** (`rounding` per currency, default `HALF_UP`): the item sell is rounded
  once; totals are the sum of rounded item sells, so `totals.sell === Σ item sells`.
- **No-rule-match** → `status: 'MISSING_MARKUP'`, `sell: null`, `complete: false`.
  Never sells at net silently.
- **Override** (`priceLock`) takes priority over rules; if `sell < net` it still
  returns but warns `BELOW_NET`.
- **Currency mismatch** throws `PricingError` (multi-currency is out of scope for M1).

Resolution order (deterministic): `priority` asc → `createdAt` asc → `id` asc.

## Out of scope (M1)

Multi-currency/FX logic (the `currency` field exists, the conversion does not),
the VoyagerX rule-loader adapter, persistence, API, UI, availability, and condition
matchers beyond `itemTypeIn` (the schema is versioned for future growth).

## Develop

```bash
npm install
npm test          # vitest run (unit + property)
npm run typecheck
npm run build
```
