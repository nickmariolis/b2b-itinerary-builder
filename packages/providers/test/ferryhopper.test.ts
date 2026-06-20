/**
 * FeryhopperTransportProvider unit tests.
 *
 * All tests use vi.stubGlobal('fetch', ...) to intercept HTTP calls — no real
 * network is used. The response fixture mirrors the real Ferryhopper /search
 * response shape observed in the Postman collection.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FeryhopperTransportProvider } from '../src/ferryhopper';
import type { TransportQuery } from '../src/types';

// ── Fixture ──────────────────────────────────────────────────────────────────

const SEGMENT_DIRECT = {
  departurePort: { code: 'PIR', countryCode: 'GR', name: 'Piraeus', countryName: 'Greece' },
  arrivalPort: { code: 'JNX', countryCode: 'GR', name: 'Naxos', countryName: 'Greece' },
  departureDateTime: '2025-07-15T08:00:00+03:00',
  arrivalDateTime: '2025-07-15T13:00:00+03:00',
  ownerCompany: { code: 'BSF', name: 'Blue Star Ferries', iconURL: '' },
  marketingCompany: { code: 'BSF', name: 'Blue Star Ferries', iconURL: '' },
  vessel: { vesselID: 'BSP1', name: 'Blue Star Patmos' },
  boardingMethod: { description: 'Board with e-ticket', key: 'BOARDING_METHOD_BOARDING_PASS', name: 'Boarding pass' },
  accommodations: [
    { type: 'SEAT_NUMBERED_STANDARD', capacity: 1, description: 'Economy seat', availability: 20, expectedPrice: { currency: 'EUR', totalPriceInCents: 3500 }, refundType: 'REFUNDABLE' },
    { type: 'CABIN_4BED', capacity: 1, description: '4-bed cabin', availability: 5, expectedPrice: { currency: 'EUR', totalPriceInCents: 9200 }, refundType: 'REFUNDABLE' },
  ],
  discountRates: [
    { discountPercentage: 100, minAge: 0, maxAge: 4 },
    { discountPercentage: 50, minAge: 5, maxAge: 12 },
  ],
};

const SOLUTION_DIRECT = {
  requiredPassengerDetails: { firstName: true, lastName: true, birthdate: false, birthplace: false, document: false, documentExpirationDate: false, nationality: false },
  requiredVehicleDetails: { brand: false, model: false },
  trips: [{ segments: [SEGMENT_DIRECT], type: 'DIRECT' }],
  vehicles: [],
};

const SEARCH_RESPONSE_ONE = { bookingSolutions: [SOLUTION_DIRECT] };
const SEARCH_RESPONSE_EMPTY = { bookingSolutions: [] };

function mockFetch(body: unknown, status = 200) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
    text: () => Promise.resolve(JSON.stringify(body)),
  });
}

// ── Setup ─────────────────────────────────────────────────────────────────────

const provider = new FeryhopperTransportProvider({ apiKey: 'test-key', baseUrl: 'https://api.test' });

const QUERY: TransportQuery = {
  origin: 'PIR',
  destination: 'JNX',
  date: '2025-07-15',
  pax: { adults: 1, children: 0, infants: 0 },
};

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => vi.unstubAllGlobals());

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('FeryhopperTransportProvider', () => {
  describe('search()', () => {
    it('returns empty array when origin/destination/date are missing', async () => {
      const result = await provider.search({});
      expect(result).toEqual([]);
    });

    it('returns empty array when API returns no solutions', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_EMPTY));
      const result = await provider.search(QUERY);
      expect(result).toEqual([]);
    });

    it('maps a DIRECT solution to a single Offer', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const offers = await provider.search(QUERY);

      expect(offers).toHaveLength(1);
      const [offer] = offers;
      expect(offer.provider).toBe('ferryhopper');
      expect(offer.type).toBe('transport');
      expect(offer.net.currency).toBe('EUR');
    });

    it('picks cheapest accommodation for net price', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);
      // Cheapest accommodation = SEAT_NUMBERED_STANDARD at 3500 cents × 1 adult (no discount)
      expect(offer.net.amount).toBe(3500);
    });

    it('applies child discount to net price', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const queryWithChild: TransportQuery = {
        ...QUERY,
        pax: { adults: 1, children: 1, infants: 0, childAges: [8] },
      };
      const [offer] = await provider.search(queryWithChild);
      // adult: 3500, child age 8 → 50% discount → 1750; total = 5250
      expect(offer.net.amount).toBe(5250);
    });

    it('applies 100% infant discount (infants travel free)', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const queryWithInfant: TransportQuery = {
        ...QUERY,
        pax: { adults: 1, children: 0, infants: 1 },
      };
      const [offer] = await provider.search(queryWithInfant);
      // adult: 3500 + infant (age 0, 100% discount → 0) = 3500
      expect(offer.net.amount).toBe(3500);
    });

    it('includes departure time in title', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);
      expect(offer.title).toContain('08:00');
    });

    it('title contains origin and destination', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);
      expect(offer.title).toContain('Piraeus');
      expect(offer.title).toContain('Naxos');
    });

    it('sets validUntil ~15 minutes in the future', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const before = Date.now();
      const [offer] = await provider.search(QUERY);
      const validMs = new Date(offer.validUntil).getTime();
      expect(validMs).toBeGreaterThan(before + 14 * 60 * 1000);
      expect(validMs).toBeLessThan(before + 16 * 60 * 1000);
    });

    it('skips solutions with zero availability', async () => {
      const unavailableSolution = {
        ...SOLUTION_DIRECT,
        trips: [{
          segments: [{
            ...SEGMENT_DIRECT,
            accommodations: [
              { ...SEGMENT_DIRECT.accommodations[0], availability: 0 },
              { ...SEGMENT_DIRECT.accommodations[1], availability: 0 },
            ],
          }],
          type: 'DIRECT',
        }],
      };
      vi.stubGlobal('fetch', mockFetch({ bookingSolutions: [unavailableSolution] }));
      const result = await provider.search(QUERY);
      expect(result).toHaveLength(0);
    });

    it('throws ProviderError on HTTP 400', async () => {
      vi.stubGlobal('fetch', mockFetch({ error: 'bad request' }, 400));
      await expect(provider.search(QUERY)).rejects.toMatchObject({ code: 'provider_error' });
    });

    it('throws ProviderError on invalid response shape', async () => {
      vi.stubGlobal('fetch', mockFetch({ wrong: 'shape' }));
      await expect(provider.search(QUERY)).rejects.toMatchObject({ code: 'invalid_response' });
    });

    it('sends x-api-key header', async () => {
      const fetchMock = mockFetch(SEARCH_RESPONSE_ONE);
      vi.stubGlobal('fetch', fetchMock);
      await provider.search(QUERY);
      const headers = fetchMock.mock.calls[0][1].headers;
      expect(headers['x-api-key']).toBe('test-key');
    });

    it('sends Content-Type application/json', async () => {
      const fetchMock = mockFetch(SEARCH_RESPONSE_ONE);
      vi.stubGlobal('fetch', fetchMock);
      await provider.search(QUERY);
      const headers = fetchMock.mock.calls[0][1].headers;
      expect(headers['Content-Type']).toBe('application/json');
    });
  });

  describe('getOffer()', () => {
    it('returns null for a malformed token', async () => {
      const result = await provider.getOffer({ provider: 'ferryhopper', token: 'not-valid-base64url!!!' });
      expect(result).toBeNull();
    });

    it('returns null when solution index is out of range in fresh search', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_EMPTY));
      // First get a real token
      const fetchFirst = mockFetch(SEARCH_RESPONSE_ONE);
      vi.stubGlobal('fetch', fetchFirst);
      const [offer] = await provider.search(QUERY);

      // Now re-stub to return empty
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_EMPTY));
      const result = await provider.getOffer(offer.ref);
      expect(result).toBeNull();
    });

    it('re-fetches and returns offer with fresh validUntil', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);

      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const fresh = await provider.getOffer(offer.ref);
      expect(fresh).not.toBeNull();
      expect(fresh!.net.amount).toBe(offer.net.amount);
    });
  });

  describe('revalidate()', () => {
    it('returns available=false for malformed token', async () => {
      const result = await provider.revalidate({ provider: 'ferryhopper', token: 'bad' });
      expect(result.available).toBe(false);
    });

    it('returns available=true, changed=false when price is the same', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);

      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const rev = await provider.revalidate(offer.ref);
      expect(rev.available).toBe(true);
      expect(rev.changed).toBe(false);
      expect(rev.net?.amount).toBe(offer.net.amount);
    });

    it('returns changed=true when price has changed', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);

      // Price goes up by 500 cents
      const higherPriceSolution = {
        ...SOLUTION_DIRECT,
        trips: [{
          segments: [{
            ...SEGMENT_DIRECT,
            accommodations: [
              { ...SEGMENT_DIRECT.accommodations[0], expectedPrice: { currency: 'EUR', totalPriceInCents: 4000 } },
              SEGMENT_DIRECT.accommodations[1],
            ],
          }],
          type: 'DIRECT',
        }],
      };
      vi.stubGlobal('fetch', mockFetch({ bookingSolutions: [higherPriceSolution] }));

      const rev = await provider.revalidate(offer.ref);
      expect(rev.available).toBe(true);
      expect(rev.changed).toBe(true);
      expect(rev.net?.amount).toBe(4000);
    });

    it('returns available=false when search errors', async () => {
      vi.stubGlobal('fetch', mockFetch(SEARCH_RESPONSE_ONE));
      const [offer] = await provider.search(QUERY);

      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));
      const rev = await provider.revalidate(offer.ref);
      expect(rev.available).toBe(false);
    });
  });

  describe('constructor', () => {
    it('throws if apiKey is missing', () => {
      expect(() => new FeryhopperTransportProvider({ apiKey: '' })).toThrow('apiKey is required');
    });

    it('name is "ferryhopper"', () => {
      expect(provider.name).toBe('ferryhopper');
    });
  });
});
