import type { Money } from '@b2b/pricing';
import type {
  BuildProposalArgs,
  ClientProposal,
  ProposalDay,
  ProposalLineItem,
} from './types';

/**
 * Build the client-facing proposal from priced data. This is the structural
 * boundary: it reads ONLY the sell price off each priced item and constructs
 * ProposalLineItem objects, which have no field for net cost or markup. There
 * is no code path by which margin reaches the returned DTO.
 */
export function buildProposal(args: BuildProposalArgs): ClientProposal {
  const { meta, pricing, items } = args;

  const sellById = new Map<string, Money | null>();
  for (const priced of pricing.items) {
    sellById.set(priced.id, priced.sell); // sell only — net and markup are not read
  }

  const byDay = new Map<number, ProposalLineItem[]>();
  for (const item of items) {
    const line: ProposalLineItem = {
      title: item.title,
      type: item.type,
      price: sellById.get(item.id) ?? null,
    };
    if (item.subtitle) line.subtitle = item.subtitle;

    const bucket = byDay.get(item.dayIndex);
    if (bucket) {
      bucket.push(line);
    } else {
      byDay.set(item.dayIndex, [line]);
    }
  }

  const days: ProposalDay[] = [...byDay.keys()]
    .sort((a, b) => a - b)
    .map((dayIndex) => ({ dayIndex, items: byDay.get(dayIndex)! }));

  return {
    meta,
    currency: pricing.currency,
    days,
    totals: { total: pricing.totals.sell, complete: pricing.complete },
  };
}
