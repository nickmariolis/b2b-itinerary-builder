import { describe, it, expect } from 'vitest';
import { priceItinerary, PricingError } from '../src/index';
import type {
  ItineraryItemInput,
  MarkupRule,
  Party,
  PricingInput,
} from '../src/index';

const PARTY: Party = { adults: 2, children: 0, infants: 0 };
const eur = (amount: number) => ({ amount, currency: 'EUR' });

function input(partial: Partial<PricingInput>): PricingInput {
  return {
    currency: 'EUR',
    items: [],
    markupRules: [],
    party: PARTY,
    ...partial,
  };
}

const transportItem: ItineraryItemInput = { id: 'i1', type: 'transport', netCost: eur(10000) };

describe('priceItinerary — basic markup', () => {
  it('applies a global percent rule', () => {
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [rule] }));
    expect(res.items[0]!.sell).toEqual(eur(11500));
    expect(res.items[0]!.markup).toEqual(eur(1500));
    expect(res.items[0]!.status).toBe('PRICED');
    expect(res.complete).toBe(true);
    expect(res.totals.sell).toEqual(eur(11500));
  });

  it('applies a flat rule', () => {
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'flat', value: 2500, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [rule] }));
    expect(res.items[0]!.sell).toEqual(eur(12500));
  });
});

describe('priceItinerary — scope and conditions', () => {
  it('per-service rule does not apply to other types', () => {
    const accomRule: MarkupRule = { id: 'r1', scope: 'accommodation', kind: 'percent', value: 1000, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [accomRule] }));
    expect(res.items[0]!.status).toBe('MISSING_MARKUP');
    expect(res.items[0]!.sell).toBeNull();
  });

  it('condition itemTypeIn gates the rule', () => {
    const rule: MarkupRule = {
      id: 'r1', scope: 'global', kind: 'percent', value: 1000, priority: 1,
      createdAt: '2026-01-01T00:00:00Z', conditions: { v: 1, itemTypeIn: ['accommodation'] },
    };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [rule] }));
    expect(res.items[0]!.status).toBe('MISSING_MARKUP');
  });
});

describe('priceItinerary — D1 missing markup', () => {
  it('flags unsellable, never sells at net, marks incomplete', () => {
    const res = priceItinerary(input({ items: [transportItem] }));
    const item = res.items[0]!;
    expect(item.sell).toBeNull();
    expect(item.markup).toBeNull();
    expect(item.warnings).toContain('MISSING_MARKUP');
    expect(res.complete).toBe(false);
    expect(res.totals.sell).toBeNull();
    expect(res.totals.net).toEqual(eur(10000));
    expect(res.warnings).toContain('MISSING_MARKUP');
  });
});

describe('priceItinerary — D4 override', () => {
  it('honors price lock over rules', () => {
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'percent', value: 5000, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const locked: ItineraryItemInput = { ...transportItem, priceLock: { sell: eur(11000) } };
    const res = priceItinerary(input({ items: [locked], markupRules: [rule] }));
    expect(res.items[0]!.status).toBe('OVERRIDDEN');
    expect(res.items[0]!.sell).toEqual(eur(11000));
    expect(res.items[0]!.appliedRules).toHaveLength(0);
  });

  it('warns BELOW_NET when override is under cost but still returns it', () => {
    const locked: ItineraryItemInput = { ...transportItem, priceLock: { sell: eur(9000) } };
    const res = priceItinerary(input({ items: [locked] }));
    expect(res.items[0]!.sell).toEqual(eur(9000));
    expect(res.items[0]!.warnings).toContain('BELOW_NET');
    expect(res.warnings).toContain('BELOW_NET');
  });
});

describe('priceItinerary — deterministic tie-break', () => {
  it('orders by priority, then createdAt, then id', () => {
    // Two flat rules, same priority; createdAt decides order. Order is irrelevant
    // for the total here, but appliedRules ordering must be deterministic.
    const a: MarkupRule = { id: 'b', scope: 'global', kind: 'flat', value: 100, priority: 1, createdAt: '2026-01-02T00:00:00Z' };
    const b: MarkupRule = { id: 'a', scope: 'global', kind: 'flat', value: 200, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [a, b] }));
    expect(res.items[0]!.appliedRules.map((r) => r.ruleId)).toEqual(['a', 'b']); // earlier createdAt first
  });
});

describe('priceItinerary — deterministic tie-break (full ordering)', () => {
  it('orders scrambled createdAt ascending under equal priority', () => {
    const rules: MarkupRule[] = [
      { id: 'x', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-03-01T00:00:00Z' },
      { id: 'y', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'z', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-02-01T00:00:00Z' },
    ];
    const res = priceItinerary(input({ items: [transportItem], markupRules: rules }));
    expect(res.items[0]!.appliedRules.map((r) => r.ruleId)).toEqual(['y', 'z', 'x']);
  });

  it('falls back to id ascending when priority and createdAt tie', () => {
    const rules: MarkupRule[] = [
      { id: 'c', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'a', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
      { id: 'b', scope: 'global', kind: 'flat', value: 1, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
    ];
    const res = priceItinerary(input({ items: [transportItem], markupRules: rules }));
    expect(res.items[0]!.appliedRules.map((r) => r.ruleId)).toEqual(['a', 'b', 'c']);
  });

  it('is stable when two rules share every sort key', () => {
    const dup: MarkupRule = { id: 'same', scope: 'global', kind: 'flat', value: 100, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [dup, { ...dup }] }));
    expect(res.items[0]!.appliedRules).toHaveLength(2);
    expect(res.items[0]!.sell).toEqual(eur(10200));
  });
});

describe('priceItinerary — condition match applies the rule', () => {
  it('applies when itemTypeIn includes the item type', () => {
    const rule: MarkupRule = {
      id: 'r1', scope: 'global', kind: 'percent', value: 1000, priority: 1,
      createdAt: '2026-01-01T00:00:00Z', conditions: { v: 1, itemTypeIn: ['transport'] },
    };
    const res = priceItinerary(input({ items: [transportItem], markupRules: [rule] }));
    expect(res.items[0]!.status).toBe('PRICED');
    expect(res.items[0]!.sell).toEqual(eur(11000));
  });
});

describe('priceItinerary — input guards', () => {
  it('throws on a non-integer flat markup value', () => {
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'flat', value: 100.5, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    expect(() => priceItinerary(input({ items: [transportItem], markupRules: [rule] }))).toThrow(PricingError);
  });

  it('throws on a non-integer locked sell', () => {
    const locked: ItineraryItemInput = { ...transportItem, priceLock: { sell: { amount: 9000.5, currency: 'EUR' } } };
    expect(() => priceItinerary(input({ items: [locked] }))).toThrow(PricingError);
  });

  it('throws on a price-lock currency mismatch', () => {
    const locked: ItineraryItemInput = { ...transportItem, priceLock: { sell: { amount: 9000, currency: 'USD' } } };
    expect(() => priceItinerary(input({ items: [locked] }))).toThrow(PricingError);
  });
});

describe('priceItinerary — D2 composition modes', () => {
  const stacked: MarkupRule[] = [
    { id: 'r1', scope: 'global', kind: 'percent', value: 1000, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
    { id: 'r2', scope: 'global', kind: 'percent', value: 1000, priority: 2, createdAt: '2026-01-02T00:00:00Z' },
  ];

  it('sequential compounds on the running subtotal', () => {
    const res = priceItinerary(input({ items: [transportItem], markupRules: stacked, compositionMode: 'sequential' }));
    // 10000 -> +10% (1000) -> 11000 -> +10% (1100) -> 12100
    expect(res.items[0]!.sell).toEqual(eur(12100));
  });

  it('flat applies each percent on net only', () => {
    const res = priceItinerary(input({ items: [transportItem], markupRules: stacked, compositionMode: 'flat' }));
    // 10000 + 10% + 10% = 12000
    expect(res.items[0]!.sell).toEqual(eur(12000));
  });

  it('defaults to sequential', () => {
    const res = priceItinerary(input({ items: [transportItem], markupRules: stacked }));
    expect(res.items[0]!.sell).toEqual(eur(12100));
  });
});

describe('priceItinerary — currency guard', () => {
  it('throws on item currency mismatch', () => {
    const bad: ItineraryItemInput = { id: 'i1', type: 'transport', netCost: { amount: 10000, currency: 'USD' } };
    expect(() => priceItinerary(input({ items: [bad] }))).toThrow(PricingError);
  });
});

describe('priceItinerary — rounding', () => {
  it('rounds the item sell once, HALF_UP', () => {
    // net 1055, 12% = 126.6 -> sell 1181.6 -> 1182
    const item: ItineraryItemInput = { id: 'i1', type: 'transport', netCost: eur(1055) };
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'percent', value: 1200, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const res = priceItinerary(input({ items: [item], markupRules: [rule] }));
    expect(res.items[0]!.sell).toEqual(eur(1182));
  });

  it('honors a per-currency HALF_EVEN override', () => {
    // net 10, 25% = 2.5 -> sell 12.5 -> HALF_EVEN -> 12 (vs HALF_UP -> 13)
    const item: ItineraryItemInput = { id: 'i1', type: 'transport', netCost: eur(10) };
    const rule: MarkupRule = { id: 'r1', scope: 'global', kind: 'percent', value: 2500, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const even = priceItinerary(input({ items: [item], markupRules: [rule], rounding: { EUR: 'HALF_EVEN' } }));
    expect(even.items[0]!.sell).toEqual(eur(12));
    const up = priceItinerary(input({ items: [item], markupRules: [rule] }));
    expect(up.items[0]!.sell).toEqual(eur(13));
  });
});

describe('priceItinerary — totals', () => {
  it('empty itinerary is complete with zero totals', () => {
    const res = priceItinerary(input({ items: [] }));
    expect(res.complete).toBe(true);
    expect(res.totals).toEqual({ net: eur(0), markup: eur(0), sell: eur(0) });
  });

  it('one missing item makes the whole total incomplete', () => {
    const rule: MarkupRule = { id: 'r1', scope: 'transport', kind: 'percent', value: 1000, priority: 1, createdAt: '2026-01-01T00:00:00Z' };
    const accom: ItineraryItemInput = { id: 'i2', type: 'accommodation', netCost: eur(5000) };
    const res = priceItinerary(input({ items: [transportItem, accom], markupRules: [rule] }));
    expect(res.items[0]!.status).toBe('PRICED');
    expect(res.items[1]!.status).toBe('MISSING_MARKUP');
    expect(res.complete).toBe(false);
    expect(res.totals.sell).toBeNull();
    expect(res.totals.net).toEqual(eur(15000));
  });
});
