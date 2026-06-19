'use client';

import { useMemo, useState } from 'react';
import { priceItinerary, type MarkupRule, type PricedItem } from '@b2b/pricing';
import { buildProposal } from '@b2b/proposal';
import type { AddContext, BuilderItem } from '@/lib/builder-types';
import { PROPOSAL_PREVIEW_KEY } from '@/lib/builder-types';
import { DayCanvas } from './DayCanvas';
import { SearchPanel, type PickedOffer } from './SearchPanel';
import { TotalsRail } from './TotalsRail';

const CURRENCY = 'EUR';

// Demo markup rules. In production these are loaded from the VoyagerX extranet DB
// by a server-side rule loader and never edited in this UI (PLAN.md D2 follow-up).
const DEMO_RULES: MarkupRule[] = [
  { id: 'global-15', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
];

const PARTY = { adults: 2, children: 0, infants: 0 };

let counter = 0;
const nextId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `item-${++counter}`;

export function Builder() {
  const [items, setItems] = useState<BuilderItem[]>([]);
  const [dayCount, setDayCount] = useState(3);
  const [ctx, setCtx] = useState<AddContext | null>(null);
  const [showMargin, setShowMargin] = useState(true);

  // Auto re-pricing (PLAN H2): the total is always current, no recompute button.
  const result = useMemo(
    () =>
      priceItinerary({
        currency: CURRENCY,
        party: PARTY,
        items: items.map((i) => ({ id: i.id, type: i.type, netCost: i.netCost })),
        markupRules: DEMO_RULES,
        compositionMode: 'sequential',
      }),
    [items],
  );

  const priced = useMemo(() => {
    const m = new Map<string, PricedItem>();
    for (const p of result.items) m.set(p.id, p);
    return m;
  }, [result]);

  const handlePick = (offer: PickedOffer) => {
    if (!ctx) return;
    setItems((prev) => [
      ...prev,
      {
        id: nextId(),
        dayIndex: ctx.dayIndex,
        type: ctx.type,
        title: offer.title,
        subtitle: offer.subtitle,
        netCost: { amount: offer.netMinor, currency: CURRENCY },
      },
    ]);
  };

  const handlePreview = () => {
    const proposal = buildProposal({
      meta: {
        title: 'Greek Islands itinerary',
        summary: `${PARTY.adults} adults · ${dayCount} days`,
        branding: { agencyName: 'Demo DMC', accentColor: '#2a9d8f', logoText: 'DEMO DMC' },
      },
      pricing: result,
      items: items.map(({ id, dayIndex, type, title, subtitle }) => ({ id, dayIndex, type, title, subtitle })),
    });
    sessionStorage.setItem(PROPOSAL_PREVIEW_KEY, JSON.stringify(proposal));
    window.open('/proposal/preview', '_blank');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh' }}>
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '14px 24px',
          borderBottom: '1px solid var(--line)',
        }}
      >
        <div>
          <div style={{ fontWeight: 700 }}>Itinerary builder</div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>
            {PARTY.adults} adults · {dayCount} days · {CURRENCY}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={showMargin} onChange={(e) => setShowMargin(e.target.checked)} />
            Margin view
          </label>
          <button
            onClick={handlePreview}
            disabled={items.length === 0}
            style={{
              background: items.length === 0 ? '#2a3550' : 'var(--accent)',
              color: '#fff',
              border: 'none',
              borderRadius: 8,
              padding: '8px 14px',
              fontWeight: 600,
              cursor: items.length === 0 ? 'not-allowed' : 'pointer',
            }}
          >
            Preview proposal
          </button>
        </div>
      </header>

      <div style={{ flex: 1, minHeight: 0, display: 'grid', gridTemplateColumns: ctx ? '1fr 360px' : '1fr' }}>
        <DayCanvas
          dayCount={dayCount}
          items={items}
          priced={priced}
          showMargin={showMargin}
          active={ctx}
          onAdd={setCtx}
          onRemove={(id) => setItems((prev) => prev.filter((i) => i.id !== id))}
          onAddDay={() => setDayCount((d) => d + 1)}
        />
        {ctx && (
          <SearchPanel ctx={ctx} currency={CURRENCY} onPick={handlePick} onClose={() => setCtx(null)} />
        )}
      </div>

      <TotalsRail result={result} showMargin={showMargin} />
    </div>
  );
}
