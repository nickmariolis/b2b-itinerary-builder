import { priceItinerary, type ItemType, type Money } from '@b2b/pricing';
import { buildProposal, type ClientProposal } from '@b2b/proposal';

interface SampleItem {
  id: string;
  dayIndex: number;
  type: ItemType;
  title: string;
  subtitle: string;
  netCost: Money;
}

// Representative proposal for the public route until persistence + tokens exist.
export function sampleProposal(): ClientProposal {
  const eur = (amount: number): Money => ({ amount, currency: 'EUR' });
  const items: SampleItem[] = [
    { id: 't1', dayIndex: 0, type: 'transport', title: 'Piraeus → Santorini · Blue Star 07:25', subtitle: 'Ferry · 5h00', netCost: eur(8600) },
    { id: 'a1', dayIndex: 0, type: 'accommodation', title: 'Santorini · Caldera View Suites', subtitle: 'Junior suite · 3 nights · BB', netCost: eur(42000) },
    { id: 'x1', dayIndex: 1, type: 'activity', title: 'Caldera Sunset Cruise', subtitle: 'Semi-private · 5h', netCost: eur(12000) },
    { id: 't2', dayIndex: 3, type: 'transport', title: 'Santorini → Mykonos · SeaJets 10:30', subtitle: 'High-speed · 2h45', netCost: eur(6900) },
    { id: 'a2', dayIndex: 3, type: 'accommodation', title: 'Mykonos · Town Hotel', subtitle: 'Double · 2 nights · BB', netCost: eur(31000) },
  ];

  const pricing = priceItinerary({
    currency: 'EUR',
    party: { adults: 2, children: 0, infants: 0 },
    items: items.map((i) => ({ id: i.id, type: i.type, netCost: i.netCost })),
    markupRules: [{ id: 'g', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' }],
    compositionMode: 'sequential',
  });

  return buildProposal({
    meta: {
      title: 'Greek Islands · Santorini & Mykonos',
      dateFrom: '2026-07-14',
      dateTo: '2026-07-19',
      summary: 'A six-day island escape for two — caldera sunsets in Santorini, then island-hop to Mykonos.',
      branding: { agencyName: 'Aegean DMC', accentColor: '#2a9d8f', logoText: 'AEGEAN' },
    },
    pricing,
    items: items.map(({ id, dayIndex, type, title, subtitle }) => ({ id, dayIndex, type, title, subtitle })),
  });
}
