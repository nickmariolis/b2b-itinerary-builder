'use client';

import { useMemo, useState } from 'react';
import { priceItinerary, type MarkupRule, type Party, type PricedItem } from '@b2b/pricing';
import { buildProposal } from '@b2b/proposal';
import type { AddContext, BuilderItem } from '@/lib/builder-types';
import { PROPOSAL_PREVIEW_KEY } from '@/lib/builder-types';
import { addDays, slotDate, tomorrowIso } from '@/lib/dates';
import { DayCanvas } from './DayCanvas';
import { SearchPanel, type PickedOffer } from './SearchPanel';
import { TotalsRail } from './TotalsRail';

const CURRENCY = 'EUR';

// Demo markup rules. In production these are loaded from the VoyagerX extranet DB
// by a server-side rule loader and never edited in this UI (PLAN.md D2 follow-up).
const DEMO_RULES: MarkupRule[] = [
  { id: 'global-15', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
];

const PARTY: Party = { adults: 2, children: 0, infants: 0 };

let counter = 0;
const nextId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `item-${++counter}`;

export function Builder({ userEmail }: { userEmail: string }) {
  const [items, setItems] = useState<BuilderItem[]>([]);
  const [dayCount, setDayCount] = useState(3);
  const [startDate, setStartDate] = useState(() => tomorrowIso());
  const [ctx, setCtx] = useState<AddContext | null>(null);
  const [showMargin, setShowMargin] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedUrl, setSavedUrl] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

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

  // Persist the itinerary + a published proposal. The server resolves the tenant
  // from the session — the client never sends a tenant id.
  const handleSave = async () => {
    setSaving(true);
    setSaveError(null);
    setSavedUrl(null);
    try {
      const res = await fetch('/api/proposals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: `Itinerary (${dayCount} days)`,
          dateFrom: startDate,
          dateTo: addDays(startDate, Math.max(0, dayCount - 1)),
          items: items.map((i) => ({
            dayIndex: i.dayIndex,
            type: i.type,
            title: i.title,
            subtitle: i.subtitle,
            netCostAmount: i.netCost.amount,
          })),
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok) {
        setSaveError(data.error ?? 'Save failed');
        return;
      }
      setSavedUrl(data.url ?? null);
    } catch {
      setSaveError('Save failed');
    } finally {
      setSaving(false);
    }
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
            {userEmail} · {dayCount} days · {CURRENCY} · <a href="/api/logout" style={{ color: 'var(--accent)' }}>Log out</a>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)' }}>
            Start date
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              style={{ background: '#0e1426', border: '1px solid var(--line)', borderRadius: 8, color: 'var(--text)', padding: '6px 8px', fontSize: 13 }}
            />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--muted)', cursor: 'pointer' }}>
            <input type="checkbox" checked={showMargin} onChange={(e) => setShowMargin(e.target.checked)} />
            Margin view
          </label>
          <button onClick={handlePreview} disabled={items.length === 0} style={btn(items.length === 0, false)}>
            Preview
          </button>
          <button onClick={handleSave} disabled={items.length === 0 || saving} style={btn(items.length === 0 || saving, true)}>
            {saving ? 'Saving…' : 'Save & publish'}
          </button>
        </div>
      </header>

      {(savedUrl || saveError) && (
        <div
          style={{
            padding: '10px 24px',
            fontSize: 13,
            background: saveError ? '#3a1820' : '#12302a',
            color: saveError ? '#ff8aa0' : '#7ee0c0',
            borderBottom: '1px solid var(--line)',
          }}
        >
          {saveError ? (
            saveError
          ) : (
            <>
              Published:{' '}
              <a href={savedUrl!} target="_blank" rel="noreferrer" style={{ color: 'inherit', fontWeight: 700 }}>
                {savedUrl}
              </a>{' '}
              — share this link with the client.
            </>
          )}
        </div>
      )}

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
          <SearchPanel
            ctx={ctx}
            currency={CURRENCY}
            party={PARTY}
            slotDate={slotDate(startDate, ctx.dayIndex)}
            onPick={handlePick}
            onClose={() => setCtx(null)}
          />
        )}
      </div>

      <TotalsRail result={result} showMargin={showMargin} />
    </div>
  );
}

function btn(disabled: boolean, primary: boolean): React.CSSProperties {
  return {
    background: disabled ? '#2a3550' : primary ? 'var(--accent)' : 'transparent',
    color: disabled ? 'var(--muted)' : primary ? '#fff' : 'var(--accent)',
    border: primary ? 'none' : '1px solid var(--line)',
    borderRadius: 8,
    padding: '8px 14px',
    fontWeight: 600,
    cursor: disabled ? 'not-allowed' : 'pointer',
  };
}
