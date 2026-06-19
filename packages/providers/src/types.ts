// Internal, normalized provider types. Business logic depends only on these —
// never on Ferryhopper/CyberHub specifics (PLAN.md §5).

export type ItemType = 'transport' | 'accommodation' | 'activity';

export interface Money {
  amount: number; // integer minor units (aligns with @b2b/pricing)
  currency: string;
}

export interface Pax {
  adults: number;
  children: number;
  infants: number;
  childAges?: number[];
}

/** Opaque, provider-defined reference — NOT a bare string (eng review 1.3). */
export interface OfferRef {
  provider: string;
  token: string;
}

export interface PriceComponents {
  base: Money;
  taxes?: Money;
  fees?: Money;
}

export interface Offer {
  provider: string;
  ref: OfferRef;
  type: ItemType;
  title: string;
  subtitle?: string;
  /** Net cost we pay — the value fed to the pricing engine. */
  net: Money;
  price: PriceComponents;
  commission?: Money;
  /** ISO timestamp; how long this quote is valid (eng review 1.3 / PLAN §12.5). */
  validUntil: string;
}

/** Re-validation result, distinct from search (eng review 1.3). */
export interface Revalidation {
  ref: OfferRef;
  available: boolean;
  net: Money | null;
  validUntil: string | null;
  /** True if price/availability changed since the original quote. */
  changed: boolean;
}

interface BaseQuery {
  pax?: Pax;
  /** Free-text filter (used by the mock; real adapters use the structured fields). */
  text?: string;
}

export interface TransportQuery extends BaseQuery {
  origin?: string;
  destination?: string;
  date?: string;
}

export interface AccommodationQuery extends BaseQuery {
  location?: string;
  checkIn?: string;
  checkOut?: string;
}

export interface ActivityQuery extends BaseQuery {
  location?: string;
  date?: string;
}

export interface InventoryProvider<Q = unknown> {
  readonly name: string;
  search(query: Q): Promise<Offer[]>;
  getOffer(ref: OfferRef): Promise<Offer | null>;
  revalidate(ref: OfferRef): Promise<Revalidation>;
  // book?(ref, pax, idempotencyKey) — Phase 2 (transactional; PLAN.md #3.4).
}

export type TransportProvider = InventoryProvider<TransportQuery>;
export type AccommodationProvider = InventoryProvider<AccommodationQuery>;
export type ActivityProvider = InventoryProvider<ActivityQuery>;

export type ProviderErrorCode = 'timeout' | 'circuit_open' | 'invalid_response' | 'provider_error';

export class ProviderError extends Error {
  constructor(
    public readonly code: ProviderErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'ProviderError';
  }
}
