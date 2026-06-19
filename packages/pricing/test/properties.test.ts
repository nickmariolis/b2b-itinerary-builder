import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { priceItinerary } from '../src/index';
import type { ItineraryItemInput, MarkupRule, PricingInput, CompositionMode } from '../src/index';

const PARTY = { adults: 2, children: 1, infants: 0 };

const itemArb = fc.record({
  id: fc.string({ minLength: 1, maxLength: 8 }),
  type: fc.constantFrom('transport', 'accommodation', 'activity') as fc.Arbitrary<ItineraryItemInput['type']>,
  netCost: fc.record({ amount: fc.integer({ min: 0, max: 10_000_00 }), currency: fc.constant('EUR') }),
});

// Global rules so they always apply; non-negative markups so sell >= net holds.
const ruleArb: fc.Arbitrary<MarkupRule> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 8 }),
  scope: fc.constant('global' as const),
  kind: fc.constantFrom('percent', 'flat') as fc.Arbitrary<MarkupRule['kind']>,
  value: fc.integer({ min: 0, max: 50_000 }),
  priority: fc.integer({ min: 0, max: 5 }),
  createdAt: fc.constantFrom('2026-01-01T00:00:00Z', '2026-02-01T00:00:00Z', '2026-03-01T00:00:00Z'),
});

const modeArb = fc.constantFrom('sequential', 'flat') as fc.Arbitrary<CompositionMode>;

function build(items: ItineraryItemInput[], rules: MarkupRule[], mode: CompositionMode): PricingInput {
  return { currency: 'EUR', items, markupRules: rules, party: PARTY, compositionMode: mode };
}

describe('property: sell >= net for every priced item', () => {
  it('holds across random non-negative rules', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { maxLength: 8 }), fc.array(ruleArb, { minLength: 1, maxLength: 4 }), modeArb, (items, rules, mode) => {
        const res = priceItinerary(build(items, rules, mode));
        for (const item of res.items) {
          if (item.status === 'PRICED') {
            expect(item.sell!.amount).toBeGreaterThanOrEqual(item.netCost.amount);
          }
        }
      }),
    );
  });
});

describe('property: totals.sell equals the sum of item sells when complete', () => {
  it('holds across random inputs', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { maxLength: 8 }), fc.array(ruleArb, { minLength: 1, maxLength: 4 }), modeArb, (items, rules, mode) => {
        const res = priceItinerary(build(items, rules, mode));
        if (res.complete) {
          const sum = res.items.reduce((acc, i) => acc + i.sell!.amount, 0);
          expect(res.totals.sell!.amount).toBe(sum);
          expect(res.totals.markup!.amount).toBe(sum - res.totals.net.amount);
        }
      }),
    );
  });
});

describe('property: deterministic — same input yields same output', () => {
  it('two runs are deep-equal', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { maxLength: 8 }), fc.array(ruleArb, { maxLength: 4 }), modeArb, (items, rules, mode) => {
        const a = priceItinerary(build(items, rules, mode));
        const b = priceItinerary(build(items, rules, mode));
        expect(a).toEqual(b);
      }),
    );
  });
});

describe('property: sequential >= flat for non-negative stacked rules', () => {
  it('sequential never undershoots flat', () => {
    fc.assert(
      fc.property(fc.array(itemArb, { minLength: 1, maxLength: 5 }), fc.array(ruleArb, { minLength: 2, maxLength: 4 }), (items, rules) => {
        const seq = priceItinerary(build(items, rules, 'sequential'));
        const flat = priceItinerary(build(items, rules, 'flat'));
        if (seq.complete && flat.complete) {
          expect(seq.totals.sell!.amount).toBeGreaterThanOrEqual(flat.totals.sell!.amount);
        }
      }),
    );
  });
});
