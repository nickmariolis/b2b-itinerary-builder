// M1 pricing engine — public types.
// Money is always integer MINOR units (e.g. euro cents). Never floats.

export type CurrencyCode = string; // ISO 4217, e.g. 'EUR'

export interface Money {
  /** Integer minor units (e.g. cents). Never a float. */
  amount: number;
  currency: CurrencyCode;
}

export type ItemType = 'transport' | 'accommodation' | 'activity';
export type MarkupScope = ItemType | 'global';
export type MarkupKind = 'percent' | 'flat';

/** Agent-level sales policy (D2). Sourced from agent preferences by the caller. */
export type CompositionMode = 'sequential' | 'flat';

export type RoundingMode = 'HALF_UP' | 'HALF_EVEN';

/** Typed, versioned condition schema (v1 minimal). AND semantics across matchers. */
export interface MarkupCondition {
  v: 1;
  itemTypeIn?: ItemType[];
}

export interface MarkupRule {
  id: string;
  scope: MarkupScope;
  kind: MarkupKind;
  /** percent → integer basis points (1200 = 12%); flat → integer minor units (itinerary currency). */
  value: number;
  /** Lower applies first under sequential composition. */
  priority: number;
  /** ISO 8601. Deterministic tie-break after priority. */
  createdAt: string;
  conditions?: MarkupCondition;
}

export interface ItineraryItemInput {
  id: string;
  type: ItemType;
  netCost: Money;
  /** Manual override — takes priority over rules (D4). */
  priceLock?: { sell: Money };
}

export interface Party {
  adults: number;
  children: number;
  infants: number;
  childAges?: number[];
}

export interface PricingInput {
  /** Itinerary currency. All item net costs, flat rules and locks must match it. */
  currency: CurrencyCode;
  items: ItineraryItemInput[];
  markupRules: MarkupRule[];
  party: Party;
  /** Agent preference (D2). Default 'sequential'. */
  compositionMode?: CompositionMode;
  /** Per-currency rounding mode. Default HALF_UP (D3). */
  rounding?: Partial<Record<CurrencyCode, RoundingMode>>;
}

export type ItemStatus = 'PRICED' | 'OVERRIDDEN' | 'MISSING_MARKUP';
export type WarningCode = 'MISSING_MARKUP' | 'BELOW_NET';

export interface AppliedRule {
  ruleId: string;
  kind: MarkupKind;
  /** Display-rounded contribution. The authoritative sell is rounded once at item level (D3). */
  contribution: Money;
}

export interface PricedItem {
  id: string;
  type: ItemType;
  netCost: Money;
  appliedRules: AppliedRule[];
  /** sell - net. Null when MISSING_MARKUP. */
  markup: Money | null;
  /** Null when MISSING_MARKUP (D1) — never silently equal to net. */
  sell: Money | null;
  status: ItemStatus;
  warnings: WarningCode[];
}

export interface PricingTotals {
  net: Money;
  /** Null when the itinerary is incomplete (any MISSING_MARKUP item). */
  markup: Money | null;
  /** Sum of rounded item sells; null when incomplete. */
  sell: Money | null;
}

export interface PricingResult {
  currency: CurrencyCode;
  items: PricedItem[];
  totals: PricingTotals;
  /** False if any item is MISSING_MARKUP. */
  complete: boolean;
  /** Deduplicated aggregate of all item warnings. */
  warnings: WarningCode[];
}
