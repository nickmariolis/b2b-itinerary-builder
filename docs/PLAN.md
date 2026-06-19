<!-- /autoplan restore point: ~/.gstack/projects/b2b-itinerary-builder/Vertex-autoplan-restore-20260619-000000.md -->
# B2B Itinerary Builder — Architecture Plan

> Status: **DRAFT v0.1** — for `/autoplan` review (CEO + design + eng + DX)
> Author: initial draft. Date: 2026-06-19.

---

## 0. Stated assumptions (correct me before build)

These are assumptions made because scope was not fully specified. Each one is a decision point:

1. **Scope = full multi-day itinerary builder.** The DMC user assembles multi-day packages
   (ferry/transport + accommodation + activities), prices them with markup, and produces a
   client-facing proposal. *Not* a thin "ferry-only booking" tool.
2. **Phase 1 does NOT do live transactional booking.** Phase 1 = search + build + price + propose
   (read/quote). Live booking/ticketing is Phase 2 (transactional, money + cancellation risk).
3. **Multi-tenant B2B.** Each DMC is a tenant; users belong to a tenant; data is tenant-isolated.
4. **VoyagerX = the DMCs' system of record / partner platform.** (Confirmed at /autoplan gate
   D2 — reversed from the original "export target" assumption.) VoyagerX owns the DMC's
   operations, accounting, supplier contracts, and inventory. We integrate *deeply and
   bi-directionally* with it — and the builder may be delivered as a VoyagerX plugin/module
   rather than a fully standalone app. **Gating action: secure a written VoyagerX integration
   spec + partnership commitment before architecture is frozen** (this can change the app shape;
   see GSTACK REVIEW REPORT → Gate Decisions).
5. **Integrations are REST/JSON** (Ferryhopper, CyberHub) behind our own adapter layer — we never
   call them directly from UI or business logic.

> ⚠️ **Open dependency:** we do not yet have the Ferryhopper and CyberHub API specs in-repo.
> The integration sections below are written against *assumed* REST/JSON capability and must be
> reconciled with the real OpenAPI/docs before the integration milestone. See §11.

---

## 1. Goal

Give DMC agents a fast tool to assemble, price, and present multi-day travel itineraries for the
Greek/island market, pulling real inventory from Ferryhopper (ferries) and CyberHub
(accommodation / additional inventory), applying the DMC's own markup rules, and outputting a
branded client proposal — with a clean path to export the result into VoyagerX.

**Success =** an agent can go from blank → priced, branded multi-day proposal in minutes, with
live availability and the DMC's commercial rules applied automatically.

---

## 2. Users & core flows

**Primary user:** DMC travel agent (B2B, not the end traveller).
**Secondary:** DMC admin (manages markup rules, branding, users, integration credentials).

**Core flow (Phase 1):**
1. Create itinerary → set traveller count, dates, party composition.
2. Add **transport leg** → search Ferryhopper → pick sailing.
3. Add **stay** → search CyberHub → pick property/room.
4. Add **activities / free-text custom items**.
5. Engine computes **net cost → markup → sell price**, per item and total.
6. Generate **proposal** (web link + PDF), branded per tenant.
7. (Phase 2) Confirm → book transactionally → export to VoyagerX.

---

## 3. Architecture overview

```
┌──────────────────────────────────────────────────────────────┐
│  Next.js 14 (App Router)  — DMC web app (SSR + RSC)            │
│  - itinerary builder UI, proposal viewer, admin               │
└───────────────┬──────────────────────────────────────────────┘
                │ REST/JSON (BFF or direct), auth via session/JWT
┌───────────────▼──────────────────────────────────────────────┐
│  Fastify API (Node, TypeScript)                                │
│  ┌────────────┬────────────┬───────────────┬────────────────┐ │
│  │ Itinerary  │  Pricing   │  Integration  │  Proposal /     │ │
│  │ service    │  engine    │  adapters     │  PDF service    │ │
│  └────────────┴────────────┴───────┬───────┴────────────────┘ │
│  Auth / tenant / RBAC middleware    │                          │
└─────────────────────────────────────┼──────────────────────────┘
        │                              │
┌───────▼────────┐        ┌────────────▼─────────────┐
│ PostgreSQL      │        │ External REST APIs        │
│ (multi-tenant)  │        │  - Ferryhopper            │
│                 │        │  - CyberHub               │
└─────────────────┘        │  - VoyagerX (export)      │
                           └───────────────────────────┘

Hosting: Azure (App Service / Container Apps), Azure PostgreSQL Flexible Server,
Azure Blob (proposal PDFs / assets), Key Vault (integration secrets).
```

> **TOPOLOGY DECISION (gate D3): single Next.js app for Phase 1.** No separate Fastify
> process. The "API" is a plain TypeScript service layer (`/server/services/*`) called by
> Next.js Route Handlers, deployed as one Container App. Pricing engine and provider adapters
> live as framework-agnostic packages (`packages/pricing`, `packages/providers`) so they're
> trivially extractable if a second consumer (VoyagerX webhooks, partner API) ever appears.
> One identity model (NextAuth session), no session→JWT cross-service handoff.

**Key principle:** integrations are isolated behind an **adapter interface** (`TransportProvider`,
`AccommodationProvider`) so business logic never knows Ferryhopper/CyberHub specifics. Makes adding
providers and testing (mocked adapters) cheap.

---

## 4. Data model (initial)

- **tenant** (DMC): id, name, branding, default currency, status.
- **user**: id, tenant_id, email, role (`admin` | `agent`), auth fields.
- **markup_rule**: id, tenant_id, scope (`transport`|`accommodation`|`activity`|`global`),
  type (`percent`|`fixed`), value, conditions (jsonb), priority.
- **itinerary**: id, tenant_id, created_by, title, status (`draft`|`proposed`|`confirmed`),
  party (jsonb: adults/children/infants), date_from, date_to, currency.
- **itinerary_item**: id, itinerary_id, type, day_index, provider, provider_ref (jsonb snapshot),
  net_cost, markup_applied, sell_price, status.
- **proposal**: id, itinerary_id, version, public_token, pdf_blob_url, generated_at.
- **integration_credential**: id, tenant_id, provider, secret_ref (Key Vault pointer), config.
- **audit_log**: tenant-scoped action trail.

Notes: tenant_id on every business row; row-level scoping enforced in the API layer (and ideally
Postgres RLS as defence-in-depth). `provider_ref` stores an immutable snapshot of what was quoted,
so a proposal stays reproducible even if live inventory changes.

---

## 5. Integration layer

Each provider implements a stable internal interface:

```ts
interface TransportProvider {
  search(q: TransportQuery): Promise<TransportOffer[]>;
  getOffer(ref: string): Promise<TransportOffer>;
  // Phase 2:
  book?(ref: string, pax: Pax): Promise<Booking>;
}
interface AccommodationProvider { search/getOffer/book? ... }
```

- **Ferryhopper** → `TransportProvider`. Search sailings by route/date/pax; return normalized
  offers (price, times, operator, fare class).
- **CyberHub** → `AccommodationProvider` (and/or additional inventory — TBD vs real API).
- **VoyagerX** → `ExportTarget`: push confirmed itinerary/booking out.

Cross-cutting: retry + timeout + circuit-breaker per provider, response caching for search
(short TTL), structured logging of every external call, secrets from Key Vault. **All offers are
normalized to internal types** before touching pricing or persistence.

---

## 6. API surface (Fastify, Phase 1)

```
POST   /itineraries                 create draft
GET    /itineraries/:id
PATCH  /itineraries/:id
POST   /itineraries/:id/items       add item (transport/stay/activity)
DELETE /itineraries/:id/items/:itemId
POST   /search/transport            proxy → Ferryhopper adapter
POST   /search/accommodation        proxy → CyberHub adapter
POST   /itineraries/:id/price       recompute pricing
POST   /itineraries/:id/proposal    generate proposal + PDF
GET    /p/:publicToken              public proposal view (no auth)
--- admin ---
CRUD   /markup-rules
CRUD   /users  (tenant-scoped)
CRUD   /integration-credentials
```

---

## 7. Pricing engine

Pure, deterministic, unit-tested module: `(items[], markupRules[], party) → pricedItems[], totals`.
Resolves applicable markup rule per item by scope + priority + conditions, applies percent/fixed,
rounds per currency, returns net/markup/sell breakdown. No I/O — fully testable. This is the
commercial heart; it gets the strictest test coverage.

---

## 8. Auth, tenancy & security

- Session-based auth for the web app (NextAuth or custom), JWT for API.
- RBAC: `admin` vs `agent`. Tenant isolation enforced on every query.
- Integration secrets in **Azure Key Vault**, never in DB plaintext or env files in repo.
- Public proposal links use unguessable tokens, optional expiry, no PII beyond what's needed.
- Postgres RLS as defence-in-depth for tenant_id.

---

## 9. Proposal output

- Branded (per-tenant logo/colors) web proposal at `/p/:token` (Next.js, server-rendered).
- PDF generated server-side with **React-PDF (`@react-pdf/renderer`)** (gate D4 — no headless
  browser; deterministic, low memory, cheap to operate on Azure) → stored in Azure Blob.
  Proposal layout is designed within React-PDF's constraints.
- Versioned: regenerating bumps version, old links can be invalidated.

---

## 10. Deployment (Azure)

- **App Service** or **Container Apps** for Next.js + Fastify (separate or co-located).
- **Azure PostgreSQL Flexible Server.**
- **Azure Blob Storage** for PDFs/assets.
- **Key Vault** for secrets.
- CI/CD: GitHub Actions → build → migrate → deploy; staging + prod slots; canary via `/canary`.

---

## 11. Phasing / milestones

| # | Milestone | Outcome |
|---|-----------|---------|
| M0 | Scaffold | Next.js 14 + Fastify + Postgres + migrations + auth skeleton + CI |
| M1 | Pricing engine | Pure, fully-tested markup engine |
| M2 | Ferryhopper adapter | Real transport search behind `TransportProvider` (needs API docs) |
| M3 | Itinerary CRUD + builder UI | Assemble + price an itinerary end-to-end |
| M4 | CyberHub adapter | Accommodation search (needs API docs) |
| M5 | Proposals | Branded web + PDF output |
| M6 | VoyagerX export | Push confirmed itineraries out |
| M7 (Phase 2) | Live booking | Transactional booking + cancellation handling |

---

## 12. Open questions / risks

1. **API specs missing** — Ferryhopper & CyberHub OpenAPI/docs + sandbox credentials needed before
   M2/M4. Biggest unknown.
2. **VoyagerX integration shape** — export format? API? file? Confirm before M6.
3. **Booking model** — does the DMC book through us (we hold credentials/money flow) or do we just
   quote and they book in their own systems? Drives whether Phase 2 exists at all.
4. **Currency / multi-currency** — single tenant currency or per-itinerary FX?
5. **Inventory freshness** — how long is a quoted price valid? Affects caching + proposal disclaimers.

---

## GSTACK REVIEW REPORT — /autoplan

> Pipeline: CEO → Design → Eng. **DX skipped** (users are DMC travel agents, not
> developers — not a dev tool/SDK/agent product). Codex **unavailable** (not installed)
> → all voices ran in degraded `[subagent-only]` mode (one independent Claude reviewer
> per phase). Greenfield: code-reading sections evaluated the architectural *intent*.

### Consensus tables (single-voice — Codex N/A)

```
CEO — single voice (Codex N/A)
  1. Right problem to solve?        Claude: NO (success metric = internal speed, not deal-win)
  2. Premises valid?                Claude: PARTIAL (stated but unvalidated; scope likely wrong)
  3. Scope calibration?             Claude: NO (maximal scope by default; wedge unexplored)
  4. Alternatives explored?         Claude: NO (no build-vs-buy-vs-extend-VoyagerX)
  5. Competitive/market risk?       Claude: HIGH (VoyagerX best-positioned; adoption tax)
  6. 6-month trajectory sound?      Claude: NO (built platform, core unproven, blocked on APIs)

ENG — single voice (Codex N/A)
  1. Architecture sound?            Claude: PARTIAL (Next+Fastify split unjustified; BFF undefined)
  2. Test coverage sufficient?      Claude: NO (pricing cases not enumerated; mocks vs assumed APIs)
  3. Performance risks addressed?   Claude: PARTIAL (PDF render path is a sleeper)
  4. Security threats covered?      Claude: NO ("ideally RLS"; public-token weak; cred model vague)
  5. Error paths handled?           Claude: NO ("fails closed" missing throughout; no idempotency)
  6. Deployment risk manageable?    Claude: PARTIAL (auto-migrate-on-deploy; slots≠Container Apps)

DESIGN — single voice (Codex N/A)
  1. Builder screen specified?      Claude: NO (one line for the core screen; reads as a wizard)
  2. States (load/empty/err/partial)Claude: NO (entirely absent — the felt experience)
  3. Net/markup/sell visibility?    Claude: NO (margin-leak landmine; needs DTO boundary)
  4. Proposal as designed artifact? Claude: NO (3 bullets for the revenue surface)
  5. Multi-leg journey modeled?     Claude: NO (day_index can't express island-hops)
```

### Cross-phase theme (flagged independently by 2+ phases — high-confidence)

**Theme 1 — "or"/"ideally" in a foundation plan.** Eng named it explicitly (topology,
hosting, PDF, RLS, auth all deferred); CEO hit the same on scope/VoyagerX; Design on
builder-as-wizard-vs-workspace. A foundation plan must nail the expensive-to-reverse
calls in M0. **Action: this report removes the cheap ones by auto-decision and surfaces
the genuine taste calls at the gate.**

**Theme 2 — API access gates everything.** CEO (critical) and Eng (test layer) both say:
building milestones, the data model, and the quote-vs-book premise all rest on Ferryhopper
& CyberHub capabilities nobody has confirmed exist. **Action: M0 is gated on real
sandbox + OpenAPI for at least Ferryhopper, before scaffolding.**

### What already exists
Nothing — empty repo, single initial commit. No leverage map applies. Every milestone is net-new.

### NOT in scope (deferred)
- Live transactional booking (Phase 2 / M7) — stays deferred; idempotency design captured now.
- Multi-currency FX — Phase 1 is single-tenant-currency, but source currency + fx_rate are
  captured in the schema from day one (cheap now, impossible to backfill).
- Full client-side proposal interaction (threaded comments, in-doc editing) — minimal
  status + "request changes" only in Phase 1.

### Auto-decisions applied to the plan (6-principle, logged below)
The following were mechanical/clear and are now folded into the design intent:

1. **RLS mandatory from M0** (not "ideally") + cross-tenant CI test. [P1, security]
2. **Money = integer minor units + (amount, currency) everywhere**; `itinerary_item` stores
   source currency + `fx_rate` + `fx_rate_at`. No floats for money. [P1]
3. **Quote snapshot** = `{request, raw_response, normalized_offer, adapter_version, quoted_at,
   valid_until, source_currency}` in a dedicated `offer_snapshot` table, not a jsonb blob on
   the item. [P1]
4. **Public proposal token** = ≥128-bit CSPRNG, stored **hashed**, **mandatory** expiry,
   `noindex`+robots-deny, rate-limited, generic 404 (no expired/not-found oracle), every view
   audited. Column → `public_token_hash`. [P1, security]
5. **Builder = persistent workspace** (day canvas + contextual search panel + always-visible
   running total), NOT a linear wizard. [P5, P1]
6. **Net/markup/sell as a DTO boundary**: the proposal-generation payload physically excludes
   net/markup fields (margin leak made structurally impossible, not UI-hidden). Add
   `manual_override`/`price_locked` to `itinerary_item`. [P1, security]
7. **Live-search states fully specified**: skeleton loading, actionable empty, human errors
   with **manual-entry fallback**, **per-provider partial degrade** (never block the whole
   build on one provider), stale-price freshness indicator. Add `quoted_at`/`price_expires_at`
   to items. [P1]
8. **Auto re-pricing**: any item add/edit/remove updates the total live; `/price` stays an
   idempotent recompute, but no manual "recompute" step in the UX. [P5]
9. **Optimistic concurrency**: `version` on `itinerary`/`itinerary_item`; `PATCH` requires
   `If-Match`, 409 on conflict. [P1]
10. **Multi-leg route/segment dimension** in the data model (location/segment per day), so
    island-hops are first-class in builder + proposal. [P1]
11. **Builder home** (itinerary list with status/client/dates/total) + **duplicate / save as
    template**. [P1]
12. **Migrations**: pick a tool in M0; expand/contract, forward-only, gated job with lock +
    tested rollback. RLS policies are versioned migrations. [P1]
13. **Search caching key** includes tenant + provider-credential identity; **priced data is
    never cached**. [P1]
14. **GDPR/EU**: all Azure resources pinned to an EU region; retention + right-to-erasure
    defined (revoke proposal + PDF + redact snapshot, audited); DPA with providers. [P1]
15. **Secret scanning** (gitleaks) in the M0 CI gate; **"fails closed"** principle — adapter
    response schema-validated (zod) at the edge, pricing refuses to persist/propose any
    0/NaN/negative sell price. [P1]
16. **Phase 2 booking idempotency** documented now: client idempotency key, `booking_attempt`
    table with states, reconcile-before-retry, never blind-retry a booking. [P1]
17. **Markup determinism**: typed+versioned condition schema (zod-validated on write), strict
    total ordering (priority, then `created_at`, then `id`), per-currency rounding mode;
    enumerated test cases incl. property tests (sell ≥ net; total = Σ items). [P1] — *the
    single-rule-wins vs ordered-composition choice is a taste decision, see gate.*

### Decision Audit Trail

| # | Phase | Decision | Class | Principle | Rationale |
|---|-------|----------|-------|-----------|-----------|
| 1 | Eng | RLS mandatory from M0 | Mechanical | P1 | Cross-tenant margin/PII leak is business-ending; app-layer-only is one missing WHERE away |
| 2 | Eng | Money as integer minor units + currency/fx captured | Mechanical | P1 | Classic money bug; can't backfill source currency/rate later |
| 3 | Eng | Dedicated offer_snapshot table w/ request+raw+version | Mechanical | P1 | jsonb output alone can't reproduce a quote across normalizer changes |
| 4 | Eng | Hardened public token (hashed, CSPRNG, mandatory expiry, noindex) | Mechanical | P1 | No-auth URL holds PII; enumeration + indexing risk |
| 5 | Design | Builder = workspace not wizard | Mechanical | P5/P1 | Itinerary building is non-linear; literal numbered list builds the wrong thing |
| 6 | Design | Net/markup/sell DTO boundary; manual override field | Mechanical | P1 | Margin must be structurally impossible to leak to client |
| 7 | Design | Full live-search states + per-provider partial degrade + manual fallback | Mechanical | P1 | Slow/flaky travel APIs are the felt experience; outage must not block the quote |
| 8 | Design | Auto re-pricing (no manual recompute) | Mechanical | P5 | Stale total is a footgun for an agent on the phone |
| 9 | Eng | Optimistic concurrency (version + If-Match) | Mechanical | P1 | Multi-tab/multi-agent clobber; cheap now |
| 10 | Design | Multi-leg route/segment dimension | Mechanical | P1 | Greek market is island-hopping; day_index alone can't model it; migration later is brutal |
| 11 | Design | Builder home + duplicate/template | Mechanical | P1 | "In minutes" fails on the 5th identical quote without reuse |
| 12 | Eng | Expand/contract gated migrations | Mechanical | P1 | Auto-migrate-on-deploy locks tables at peak |
| 13 | Eng | Tenant-scoped cache key; never cache priced data | Mechanical | P1 | Cross-tenant cache bleed |
| 14 | Eng | EU region + GDPR retention/erasure + DPA | Mechanical | P1 | EU DMCs + EU traveller PII; compliance gate before go-live |
| 15 | Eng | Secret scanning + fails-closed adapters + price guard | Mechanical | P1 | Greenfield is when to add it; NaN-price proposal is the 2am bug |
| 16 | Eng | Phase 2 idempotency design captured now | Mechanical | P1 | Money path; double-book/double-charge on retry |
| 17 | Eng | Markup engine determinism (typed conditions, total order, rounding) | Mechanical | P1 | "Commercial heart" is non-deterministic/untestable as drawn |
| 18 | CEO | M0 gated on real Ferryhopper sandbox+OpenAPI before scaffolding | Mechanical | P2 | Everything downstream inherits unconfirmed-API risk |
| T1 | CEO | Scope: full builder vs ferry-first wedge | **TASTE/PREMISE** | — | Surfaced at gate — user's call |
| T2 | CEO | VoyagerX: export target vs partner/system-of-record | **TASTE/PREMISE** | — | Surfaced at gate — user's call |
| T3 | Eng | Topology: single Next app vs Next+Fastify | **TASTE** | — | Surfaced at gate (recommend single app for Phase 1) |
| T4 | Eng | PDF: React-PDF vs containerized headless Chromium worker | **TASTE** | — | Surfaced at gate (recommend React-PDF) |
| T5 | Eng | Markup: single-rule-wins vs ordered composition | **TASTE** | — | Surfaced at gate (recommend composition — real DMC pricing stacks) |
| T6 | CEO | Multi-tenant machinery now vs defer to tenant #2 | **TASTE** | — | Surfaced at gate (RLS stays; question is the rest) |

### Gate Decisions (confirmed by user) — STATUS: APPROVED

| ID | Decision | Choice | Impact |
|----|----------|--------|--------|
| D1 | Scope | **Full multi-day builder** (user kept original direction over wedge recommendation) | Larger M0–M5; API-access gate (decision #18) is the safety net |
| D2 | VoyagerX role | **Partnership / system-of-record** (reversed from export-target) | Deeper bi-directional integration; app may be a VoyagerX plugin/module; **secure integration spec before freezing architecture** |
| D3 | Topology | **Single Next.js app** for Phase 1 | One deploy unit, one auth model; pricing/providers as extractable packages |
| D4 | PDF | **React-PDF** | No headless Chromium; low-ops; layout designed within its constraints |
| T5 | Markup | **Ordered composition** (default, not single-rule-wins) | Engine composes markup + fees deterministically |
| T6 | Multi-tenancy | **RLS mandatory from M0; defer rest of multi-tenant machinery to tenant #2** | Faster design-partner phase without losing isolation |

**Next:** the plan is reviewed and approved. Before M0 build starts, two hard gates remain
(both auto-flagged, neither is code): (1) Ferryhopper sandbox + OpenAPI in hand; (2) VoyagerX
integration spec + partnership commitment. Until those land, M1 (pure pricing engine) is the
only safely-buildable milestone.

