import type { ItemType } from '@b2b/pricing';

// Stub provider search. The real Ferryhopper / CyberHub adapters are blocked on
// API access (PLAN.md §12.1), so this returns canned offers with simulated
// latency so the builder's loading / empty / error states are exercisable.
// Type the query 'fail' to simulate a provider outage.

export interface SearchOffer {
  id: string;
  title: string;
  subtitle: string;
  /** net cost, integer minor units (EUR). */
  netMinor: number;
}

const CANNED: Record<ItemType, SearchOffer[]> = {
  transport: [
    { id: 't-bluestar', title: 'Piraeus → Santorini · Blue Star 07:25', subtitle: 'Ferry · 5h00 · economy', netMinor: 8600 },
    { id: 't-seajets', title: 'Piraeus → Santorini · SeaJets 07:00', subtitle: 'High-speed · 4h35', netMinor: 11200 },
    { id: 't-sjmyk', title: 'Santorini → Mykonos · SeaJets 10:30', subtitle: 'High-speed · 2h45', netMinor: 6900 },
  ],
  accommodation: [
    { id: 'a-caldera', title: 'Santorini · Caldera View Suites', subtitle: 'Junior suite · 3 nights · BB', netMinor: 42000 },
    { id: 'a-oia', title: 'Santorini · Oia Boutique', subtitle: 'Sea view · 3 nights · BB', netMinor: 58000 },
    { id: 'a-myk', title: 'Mykonos · Town Hotel', subtitle: 'Double · 2 nights · BB', netMinor: 31000 },
  ],
  activity: [
    { id: 'x-cruise', title: 'Santorini Caldera Sunset Cruise', subtitle: 'Semi-private · 5h', netMinor: 12000 },
    { id: 'x-wine', title: 'Santorini Wine Tasting Tour', subtitle: 'Half-day · guided', netMinor: 7000 },
    { id: 'x-delos', title: 'Mykonos → Delos Day Trip', subtitle: 'Guided · 6h', netMinor: 9000 },
  ],
};

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function searchOffers(type: ItemType, query: string): Promise<SearchOffer[]> {
  await delay(600); // simulated provider latency
  if (query.trim().toLowerCase() === 'fail') {
    throw new Error('Provider unavailable');
  }
  const all = CANNED[type];
  const q = query.trim().toLowerCase();
  return q ? all.filter((o) => o.title.toLowerCase().includes(q)) : all;
}
