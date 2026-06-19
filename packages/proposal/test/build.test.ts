import { describe, it, expect } from 'vitest';
import { priceItinerary } from '@b2b/pricing';
import type { PricingInput } from '@b2b/pricing';
import { buildProposal } from '../src/index';
import type { ProposalItemInput, ProposalMeta } from '../src/index';

const META: ProposalMeta = {
  title: 'Greek Islands',
  branding: { agencyName: 'Demo DMC', accentColor: '#5b8cff' },
};

const eur = (amount: number) => ({ amount, currency: 'EUR' });

function pricing(input: Partial<PricingInput>): ReturnType<typeof priceItinerary> {
  return priceItinerary({ currency: 'EUR', items: [], markupRules: [], party: { adults: 2, children: 0, infants: 0 }, ...input });
}

// Distinct numbers so substring checks are unambiguous: net 23456 + flat 1111 = sell 24567.
const NET = 23456;
const FLAT = 1111;
const SELL = 24567;

const flatRule = { id: 'r1', scope: 'global' as const, kind: 'flat' as const, value: FLAT, priority: 1, createdAt: '2026-01-01T00:00:00Z' };

describe('buildProposal — structure', () => {
  it('groups items by day in ascending order, sell only', () => {
    const items: ProposalItemInput[] = [
      { id: 'b', dayIndex: 2, title: 'Hotel', subtitle: '3 nights', type: 'accommodation' },
      { id: 'a', dayIndex: 0, title: 'Ferry', type: 'transport' },
    ];
    const pr = pricing({
      items: [
        { id: 'a', type: 'transport', netCost: eur(NET) },
        { id: 'b', type: 'accommodation', netCost: eur(50000) },
      ],
      markupRules: [flatRule],
    });
    const proposal = buildProposal({ meta: META, pricing: pr, items });

    expect(proposal.days.map((d) => d.dayIndex)).toEqual([0, 2]);
    expect(proposal.days[0]!.items[0]).toEqual({ title: 'Ferry', type: 'transport', price: eur(SELL) });
    expect(proposal.days[1]!.items[0]).toEqual({ title: 'Hotel', subtitle: '3 nights', type: 'accommodation', price: eur(51111) });
    expect(proposal.currency).toBe('EUR');
  });

  it('keeps multiple items on the same day together, in insertion order', () => {
    const items: ProposalItemInput[] = [
      { id: 'a', dayIndex: 1, title: 'Ferry', type: 'transport' },
      { id: 'b', dayIndex: 1, title: 'Sunset cruise', type: 'activity' },
    ];
    const pr = pricing({
      items: [
        { id: 'a', type: 'transport', netCost: eur(NET) },
        { id: 'b', type: 'activity', netCost: eur(12000) },
      ],
      markupRules: [flatRule],
    });
    const proposal = buildProposal({ meta: META, pricing: pr, items });
    expect(proposal.days).toHaveLength(1);
    expect(proposal.days[0]!.items.map((i) => i.title)).toEqual(['Ferry', 'Sunset cruise']);
  });

  it('passes through totals and completeness', () => {
    const pr = pricing({ items: [{ id: 'a', type: 'transport', netCost: eur(NET) }], markupRules: [flatRule] });
    const proposal = buildProposal({ meta: META, pricing: pr, items: [{ id: 'a', dayIndex: 0, title: 'Ferry', type: 'transport' }] });
    expect(proposal.totals).toEqual({ total: eur(SELL), complete: true });
  });

  it('emits a null price for an unpriced (missing-markup) item and marks incomplete', () => {
    const pr = pricing({ items: [{ id: 'a', type: 'transport', netCost: eur(NET) }] }); // no rules
    const proposal = buildProposal({ meta: META, pricing: pr, items: [{ id: 'a', dayIndex: 0, title: 'Ferry', type: 'transport' }] });
    expect(proposal.days[0]!.items[0]!.price).toBeNull();
    expect(proposal.totals.complete).toBe(false);
    expect(proposal.totals.total).toBeNull();
  });

  it('emits a null price when an item has no matching priced row', () => {
    const pr = pricing({ items: [], markupRules: [flatRule] });
    const proposal = buildProposal({ meta: META, pricing: pr, items: [{ id: 'ghost', dayIndex: 0, title: 'Orphan', type: 'activity' }] });
    expect(proposal.days[0]!.items[0]!.price).toBeNull();
  });
});

describe('buildProposal — net/markup never leak (the structural boundary)', () => {
  it('produces a DTO with no net or markup anywhere', () => {
    const pr = pricing({ items: [{ id: 'a', type: 'transport', netCost: eur(NET) }], markupRules: [flatRule] });
    // sanity: the priced input DOES carry net + markup
    expect(pr.items[0]!.markup).toEqual(eur(FLAT));

    const proposal = buildProposal({ meta: META, pricing: pr, items: [{ id: 'a', dayIndex: 0, title: 'Ferry', type: 'transport' }] });

    // No forbidden keys anywhere in the tree.
    const keys = new Set<string>();
    const walk = (v: unknown): void => {
      if (v && typeof v === 'object') {
        for (const [k, val] of Object.entries(v)) {
          keys.add(k);
          walk(val);
        }
      }
    };
    walk(proposal);
    for (const forbidden of ['net', 'netCost', 'markup', 'markupTotal', 'cost']) {
      expect(keys.has(forbidden)).toBe(false);
    }

    // No forbidden values in the serialized DTO.
    const json = JSON.stringify(proposal);
    expect(json).not.toContain(String(NET)); // net cost
    expect(json).not.toContain(String(FLAT)); // markup amount
    expect(json).toContain(String(SELL)); // sell IS present
  });
});
