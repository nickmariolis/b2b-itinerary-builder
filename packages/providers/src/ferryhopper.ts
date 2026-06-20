/**
 * FeryhopperTransportProvider
 *
 * Implements TransportProvider against the Ferryhopper API (FerryhAPI).
 *
 * Auth:      x-api-key header — one key per DMC (shared across tenants).
 * Base URL:  FERRYHOPPER_BASE_URL env var, e.g. https://api.ferryhopper.com/v1
 *
 * Design decisions (M1):
 * - One Offer per bookingSolution returned by POST /search.
 * - Net price = sum of cheapest-available accommodation across all segments,
 *   multiplied by the number of passengers (after applying age-based discounts).
 * - The OfferRef.token is a base64url-encoded JSON blob with enough info to
 *   re-run the search and locate the same solution for revalidation.
 *   Ferryhopper has no "get single offer" endpoint in v1.
 * - validUntil is set to 15 minutes from now (short-lived live prices).
 * - Booking/cancellation: Phase 2 (stubs with TODO comments).
 */

import { z } from 'zod';
import {
  type Offer,
  type OfferRef,
  ProviderError,
  type Revalidation,
  type TransportProvider,
  type TransportQuery,
} from './types';
import { normalizeOffer } from './validate';

// ── Zod schema for the /search response ──────────────────────────────────────

const portSchema = z.object({
  code: z.string(),
  countryCode: z.string(),
  name: z.string(),
  countryName: z.string(),
});

const companySchema = z.object({
  code: z.string(),
  name: z.string(),
  iconURL: z.string().optional(),
});

const accommodationSchema = z.object({
  type: z.string(),
  capacity: z.number().int(),
  description: z.string(),
  availability: z.number().int(),
  expectedPrice: z.object({
    currency: z.string(),
    totalPriceInCents: z.number().int(),
  }),
  refundType: z.string(),
});

const discountRateSchema = z.object({
  discountPercentage: z.number(),
  minAge: z.number(),
  maxAge: z.number(),
});

const segmentSchema = z.object({
  departurePort: portSchema,
  arrivalPort: portSchema,
  departureDateTime: z.string(),
  arrivalDateTime: z.string(),
  ownerCompany: companySchema,
  marketingCompany: companySchema,
  vessel: z.object({ vesselID: z.string(), name: z.string() }),
  boardingMethod: z.object({
    description: z.string(),
    key: z.string(),
    name: z.string(),
  }),
  accommodations: z.array(accommodationSchema),
  discountRates: z.array(discountRateSchema),
});

const tripSchema = z.object({
  segments: z.array(segmentSchema),
  type: z.enum(['DIRECT', 'PROVIDER_INDIRECT', 'INDIRECT']),
});

const bookingSolutionSchema = z.object({
  requiredPassengerDetails: z.record(z.boolean()),
  requiredVehicleDetails: z.record(z.boolean()),
  trips: z.array(tripSchema),
  vehicles: z.array(z.unknown()),
});

const searchResponseSchema = z.object({
  bookingSolutions: z.array(bookingSolutionSchema),
});

type BookingSolution = z.infer<typeof bookingSolutionSchema>;
type Segment = z.infer<typeof segmentSchema>;

// ── Token encoding ────────────────────────────────────────────────────────────

interface FeryhopperTokenPayload {
  departurePortCode: string;
  arrivalPortCode: string;
  departureDate: string;
  passengers: Array<{ ref: string; age: number; sex?: string | null }>;
  /** Index into bookingSolutions array (for stable re-identification). */
  solutionIndex: number;
  /** Cheapest accommodation type selected per segment (for revalidation match). */
  selectedAccommodations: string[];
  /** Cached net price in cents at time of search. */
  netCents: number;
  currency: string;
}

function encodeToken(payload: FeryhopperTokenPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url');
}

function decodeToken(token: string): FeryhopperTokenPayload | null {
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf8')) as FeryhopperTokenPayload;
  } catch {
    return null;
  }
}

// ── Price calculation helpers ─────────────────────────────────────────────────

/**
 * Find the discount percentage applicable to a passenger age from a segment's
 * discountRates array. Returns 0 if no discount applies.
 */
function discountForAge(discountRates: Segment['discountRates'], age: number): number {
  for (const rate of discountRates) {
    if (age >= rate.minAge && age <= rate.maxAge) {
      return rate.discountPercentage;
    }
  }
  return 0;
}

/**
 * Cheapest available accommodation for a segment. Returns null if no
 * accommodation has availability > 0.
 */
function cheapestAccommodation(
  segment: Segment,
): { type: string; pricePerPax: number; currency: string } | null {
  const available = segment.accommodations.filter((a) => a.availability > 0);
  if (available.length === 0) return null;
  const cheapest = available.reduce((min, a) =>
    a.expectedPrice.totalPriceInCents < min.expectedPrice.totalPriceInCents ? a : min,
  );
  return {
    type: cheapest.type,
    pricePerPax: cheapest.expectedPrice.totalPriceInCents,
    currency: cheapest.expectedPrice.currency,
  };
}

/**
 * Total net price for a booking solution across all segments and passengers.
 *
 * Per-pax price for a segment = cheapest accommodation price × (1 − discount%).
 * We sum across all segments; currency is assumed to be the same for all.
 */
function computeNet(
  solution: BookingSolution,
  passengers: FeryhopperTokenPayload['passengers'],
): { netCents: number; currency: string; selectedAccommodations: string[] } | null {
  let totalCents = 0;
  let currency = 'EUR';
  const selectedAccommodations: string[] = [];

  for (const trip of solution.trips) {
    for (const segment of trip.segments) {
      const cheapest = cheapestAccommodation(segment);
      if (!cheapest) return null; // segment has no availability → skip solution

      selectedAccommodations.push(cheapest.type);
      currency = cheapest.currency;

      for (const pax of passengers) {
        const discount = discountForAge(segment.discountRates, pax.age);
        const paxPrice = Math.round(cheapest.pricePerPax * (1 - discount / 100));
        totalCents += paxPrice;
      }
    }
  }

  return { netCents: totalCents, currency, selectedAccommodations };
}

// ── Offer builder ─────────────────────────────────────────────────────────────

function buildTitle(solution: BookingSolution): string {
  // e.g. "Piraeus → Naxos · Blue Star Ferry · DIRECT"
  const firstSeg = solution.trips[0]?.segments[0];
  if (!firstSeg) return 'Ferry';

  const origin = firstSeg.departurePort.name;
  const lastTrip = solution.trips[solution.trips.length - 1];
  const lastSegArr = lastTrip?.segments ?? [];
  const lastSeg = lastSegArr[lastSegArr.length - 1] ?? firstSeg;
  const dest = lastSeg.arrivalPort.name;
  const company = firstSeg.ownerCompany.name;

  const depTime = firstSeg.departureDateTime.slice(11, 16); // HH:MM
  const type = solution.trips[0]?.type ?? 'DIRECT';
  const label = type === 'DIRECT' ? 'Direct' : 'Via connection';

  return `${origin} → ${dest} · ${company} ${depTime} · ${label}`;
}

function buildSubtitle(solution: BookingSolution): string {
  const firstSeg = solution.trips[0]?.segments[0];
  if (!firstSeg) return '';

  const lastTrip = solution.trips[solution.trips.length - 1];
  const lastSegArr = lastTrip?.segments ?? [];
  const lastSeg = lastSegArr[lastSegArr.length - 1] ?? firstSeg;

  const dep = new Date(firstSeg.departureDateTime);
  const arr = new Date(lastSeg.arrivalDateTime);
  const durationMs = arr.getTime() - dep.getTime();
  const hours = Math.floor(durationMs / 3_600_000);
  const mins = Math.floor((durationMs % 3_600_000) / 60_000);
  const vessel = firstSeg.vessel.name;

  return `${vessel} · ${hours}h${mins > 0 ? `${mins.toString().padStart(2, '0')}` : '00'}`;
}

function solutionToOffer(
  solution: BookingSolution,
  solutionIndex: number,
  searchParams: Omit<FeryhopperTokenPayload, 'solutionIndex' | 'selectedAccommodations' | 'netCents' | 'currency'>,
): Offer | null {
  const net = computeNet(solution, searchParams.passengers);
  if (!net) return null; // unavailable

  const payload: FeryhopperTokenPayload = {
    ...searchParams,
    solutionIndex,
    selectedAccommodations: net.selectedAccommodations,
    netCents: net.netCents,
    currency: net.currency,
  };

  // validUntil: 15 minutes from now (live ferry prices are short-lived)
  const validUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();

  const raw = {
    provider: 'ferryhopper',
    token: encodeToken(payload),
    type: 'transport' as const,
    title: buildTitle(solution),
    subtitle: buildSubtitle(solution),
    net: { amount: net.netCents, currency: net.currency },
    base: { amount: net.netCents, currency: net.currency },
    validUntil,
  };

  return normalizeOffer(raw);
}

// ── Provider class ────────────────────────────────────────────────────────────

export interface FeryhopperConfig {
  apiKey: string;
  baseUrl?: string;
  /** Language for localised names (default: 'en'). */
  language?: string;
}

export class FeryhopperTransportProvider implements TransportProvider {
  readonly name = 'ferryhopper';

  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly language: string;

  constructor(config: FeryhopperConfig) {
    if (!config.apiKey) throw new Error('FeryhopperTransportProvider: apiKey is required');
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl ?? process.env['FERRYHOPPER_BASE_URL'] ?? 'https://api.ferryhopper.com/v1').replace(/\/$/, '');
    this.language = config.language ?? 'en';
  }

  // ── HTTP helper ─────────────────────────────────────────────────────────────

  private async post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey,
        Accept: 'application/json',
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new ProviderError(
        'provider_error',
        `Ferryhopper ${path} → HTTP ${res.status}: ${text.slice(0, 200)}`,
      );
    }

    return res.json() as Promise<T>;
  }

  // ── search ──────────────────────────────────────────────────────────────────

  async search(query: TransportQuery): Promise<Offer[]> {
    if (!query.origin || !query.destination || !query.date) {
      // Not enough to call Ferryhopper — return empty rather than throw
      return [];
    }

    // Build a passengers array from the Pax structure.
    // If no pax info, default to 1 adult (age 30).
    const pax = query.pax;
    const passengers: FeryhopperTokenPayload['passengers'] = [];
    let ref = 1;

    const adults = pax?.adults ?? 1;
    const children = pax?.children ?? 0;
    const infants = pax?.infants ?? 0;
    const childAges = pax?.childAges ?? [];

    for (let i = 0; i < adults; i++) {
      passengers.push({ ref: `pax${ref++}`, age: 30 });
    }
    for (let i = 0; i < children; i++) {
      passengers.push({ ref: `pax${ref++}`, age: childAges[i] ?? 8 });
    }
    for (let i = 0; i < infants; i++) {
      passengers.push({ ref: `pax${ref++}`, age: 0 });
    }

    const requestBody = {
      passengers,
      language: this.language,
      departurePortCode: query.origin,
      arrivalPortCode: query.destination,
      departureDate: query.date,
    };

    let raw: unknown;
    try {
      raw = await this.post('/search', requestBody);
    } catch (err) {
      if (err instanceof ProviderError) throw err;
      throw new ProviderError('provider_error', String(err));
    }

    const parsed = searchResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new ProviderError('invalid_response', parsed.error.message);
    }

    const searchParams = {
      departurePortCode: query.origin,
      arrivalPortCode: query.destination,
      departureDate: query.date,
      passengers,
    };

    const offers: Offer[] = [];
    for (let i = 0; i < parsed.data.bookingSolutions.length; i++) {
      const solution = parsed.data.bookingSolutions[i];
      if (solution == null) continue;
      const offer = solutionToOffer(solution, i, searchParams);
      if (offer) offers.push(offer);
    }

    return offers;
  }

  // ── getOffer ────────────────────────────────────────────────────────────────

  async getOffer(ref: OfferRef): Promise<Offer | null> {
    const payload = decodeToken(ref.token);
    if (!payload) return null;

    // Re-run the search to get fresh data
    const raw = await this.post('/search', {
      passengers: payload.passengers,
      language: this.language,
      departurePortCode: payload.departurePortCode,
      arrivalPortCode: payload.arrivalPortCode,
      departureDate: payload.departureDate,
    }).catch(() => null);

    if (!raw) return null;

    const parsed = searchResponseSchema.safeParse(raw);
    if (!parsed.success) return null;

    const solution = parsed.data.bookingSolutions[payload.solutionIndex];
    if (solution == null) return null;

    const searchParams = {
      departurePortCode: payload.departurePortCode,
      arrivalPortCode: payload.arrivalPortCode,
      departureDate: payload.departureDate,
      passengers: payload.passengers,
    };

    return solutionToOffer(solution, payload.solutionIndex, searchParams);
  }

  // ── revalidate ──────────────────────────────────────────────────────────────

  async revalidate(ref: OfferRef): Promise<Revalidation> {
    const payload = decodeToken(ref.token);
    if (!payload) {
      return { ref, available: false, net: null, validUntil: null, changed: false };
    }

    let raw: unknown;
    try {
      raw = await this.post('/search', {
        passengers: payload.passengers,
        language: this.language,
        departurePortCode: payload.departurePortCode,
        arrivalPortCode: payload.arrivalPortCode,
        departureDate: payload.departureDate,
      });
    } catch {
      return { ref, available: false, net: null, validUntil: null, changed: false };
    }

    const parsed = searchResponseSchema.safeParse(raw);
    if (!parsed.success) {
      return { ref, available: false, net: null, validUntil: null, changed: false };
    }

    const solution = parsed.data.bookingSolutions[payload.solutionIndex];
    if (solution == null) {
      return { ref, available: false, net: null, validUntil: null, changed: false };
    }

    const freshNet = computeNet(solution, payload.passengers);
    if (!freshNet) {
      return { ref, available: false, net: null, validUntil: null, changed: false };
    }

    const newNet = { amount: freshNet.netCents, currency: freshNet.currency };
    const changed = freshNet.netCents !== payload.netCents;
    const validUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    return { ref, available: true, net: newNet, validUntil, changed };
  }

  // ── Phase 2: Booking flow ───────────────────────────────────────────────────
  //
  // Endpoints (from sequence diagram):
  //
  //   POST /booking/estimate-prices
  //     Validate price & availability immediately before creating a booking.
  //     Use instead of /search when a confirmed, seat-locked price is needed.
  //
  //   POST /booking
  //     Body: { passengers, accommodations, ... }
  //     Response: { bookingCode: string, status: 'PENDING' }
  //     The bookingCode is the idempotency key for all subsequent operations.
  //
  //   POST /booking/confirm
  //     Body: { bookingCode }
  //     On success: returns tokens (carrier ticket tokens, NOT the final PDF yet).
  //     Response: async — carrier issues tickets separately after confirm returns.
  //     CRITICAL: if timeout → UNKNOWN state → wait, then GET /booking to check status
  //       BEFORE retrying confirm. Only retry confirm if status is still PENDING.
  //       Idempotent retry uses same bookingCode.
  //     If still uncertain after retries → mark booking UNKNOWN → skip confirm →
  //       trigger manual review / ops notification.
  //     Circuit breaker: do NOT attempt confirm when circuit is OPEN.
  //
  //   GET /booking?bookingCode=...
  //     Poll until status is PENDING → SUCCESSFUL | FAILED.
  //     Use after UNKNOWN confirm state to determine actual outcome before retry.
  //     Also use as the delay step before getting boarding document.
  //
  //   POST /estimate-refund?bookingCode=...
  //     Optional pre-cancellation step to show refund amount to user.
  //     May return 404 if endpoint not available for this booking; skip gracefully.
  //     If circuit OPEN → skip estimate, proceed directly to cancel with no refund preview.
  //
  //   POST /ante-cancellation?bookingCode=...
  //     Cancel the booking. Response includes refund result.
  //     If UNKNOWN outcome (timeout) → retry cancellation (idempotent, same bookingCode).
  //     If still uncertain after retries → mark as UNKNOWN → trigger MANUAL CANCELLATION
  //       (ops must contact carrier directly). Circuit OPEN → fast fail → manual only.
  //
  // Implementation notes:
  //   - All booking calls must carry the same idempotencyKey (= bookingCode from step 1).
  //   - Confirm flow: POST /booking → store bookingCode → POST /booking/confirm →
  //       on UNKNOWN: GET /booking (poll) → retry confirm only if still PENDING.
  //   - Cancellation flow: GET /estimate-refund (optional) → POST /ante-cancellation →
  //       on UNKNOWN: retry ante-cancellation → if still UNKNOWN → manual ops flag.
  //   - Store bookingCode in the platform DB immediately after POST /booking succeeds so
  //     it survives server restarts (critical for orphan detection / manual recovery).
  //   - Exponential backoff: max 5 retries; delays ~1s, 2s, 4s, 8s, 16s.
  //   - "Show ticket preparing" UI state: display when boarding doc not yet available
  //     (delayed issuance path); poll in background, update UI when doc arrives.
  //
  // TODO(Phase 2): implement book(ref, pax, idempotencyKey): Promise<FeryhopperBookingResult>
  // TODO(Phase 2): implement confirmBooking(bookingCode): Promise<FeryhopperConfirmResult>
  // TODO(Phase 2): pollBookingStatus(bookingCode, maxAttempts?): Promise<'SUCCESSFUL'|'FAILED'|'UNKNOWN'>
  // TODO(Phase 2): estimateRefund(bookingCode): Promise<{refundAmountCents: number} | null>
  // TODO(Phase 2): cancelBooking(bookingCode): Promise<FeryhopperCancellationResult>

  // ── Phase 2: Ticket / Boarding document retrieval ──────────────────────────
  //
  // After POST /booking the carrier issues tickets. Issuance can be:
  //
  //   A) Immediate — response includes boardingMethod.url + identifiers (PDF/page ready).
  //
  //   B) Delayed (30s–3min) — response returns boardingMethod.url only (no identifiers yet).
  //      Platform must poll the URL until document is available.
  //
  // Polling strategy for boardingMethod.url:
  //   - GET boardingMethod.url
  //   - If 404 / empty → retry with exponential backoff, max 5 attempts
  //   - If circuit OPEN → fast fail (do NOT poll; surface URL to user for manual retrieval)
  //   - If still failing after 5 attempts → keep polling in background; surface pending state
  //
  // Boarding document types (driven by boardingMethod.key from /search response):
  //
  //   BOARDING_METHOD_BOARDING_PASS          → Ferryhopper-hosted PDF/QR code
  //                                            GET boardingPassUrl → fetch PDF/QR from Ferryhopper
  //
  //   ETICKET / PRINTED_ETICKET             → Redirect to carrier's external check-in URL
  //                                            boardingMethod.url = check-in page URL
  //                                            Carrier returns boarding pass (varies per operator)
  //
  //   BOARDING_METHOD_BOARDING_PASS_KIOSK   → Physical pickup at port/kiosk
  //                                            No document to fetch; show port instructions to user
  //
  //   ID_BOARDING                            → Show government ID at port; no document needed
  //
  //   EMAIL_BASED                            → Carrier emails ticket directly to passenger
  //                                            Poll URL until delivery confirmed
  //
  // NOTE: boardingMethod.key is already captured in the /search response (segmentSchema above).
  // Store it in the booking record so the correct retrieval path can be selected post-confirm.
  //
  // TODO(Phase 2): fetchBoardingDocument(bookingCode, boardingMethodKey, boardingUrl):
  //                  Promise<{type: 'pdf'|'url'|'none'; data: string | null}>
  // TODO(Phase 2): pollUntilDocumentReady(url, maxAttempts?: number): Promise<Buffer | null>
}

/**
 * Factory — reads FERRYHOPPER_API_KEY + FERRYHOPPER_BASE_URL from environment.
 * Call this in server/providers.ts instead of instantiating directly.
 */
export function createFeryhopperProvider(overrides?: Partial<FeryhopperConfig>): FeryhopperTransportProvider {
  const apiKey = overrides?.apiKey ?? process.env['FERRYHOPPER_API_KEY'] ?? '';
  if (!apiKey) {
    throw new Error(
      'FERRYHOPPER_API_KEY environment variable is required to use FeryhopperTransportProvider',
    );
  }
  return new FeryhopperTransportProvider({ apiKey, ...overrides });
}
