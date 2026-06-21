'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Party } from '@b2b/pricing';
import type { AddContext } from '@/lib/builder-types';
import { ITEM_TYPE_LABEL } from '@/lib/builder-types';
import type { Port } from '@/lib/ports';
import { formatMoney } from '@/lib/format';
import { PortAutocomplete } from './PortAutocomplete';

type Status = 'idle' | 'loading' | 'results' | 'empty' | 'error';

interface ApiOffer {
  ref: { provider: string; token: string };
  title: string;
  subtitle?: string;
  netMinor: number;
  currency: string;
}

export interface PickedOffer {
  title: string;
  subtitle?: string;
  netMinor: number;
}

export function SearchPanel({
  ctx,
  currency,
  party,
  slotDate,
  onPick,
  onClose,
}: {
  ctx: AddContext;
  currency: string;
  /** Itinerary party — seeds the transport pax editor. */
  party: Party;
  /** Calendar date for this day-slot (trip start + dayIndex), prefilled into the form. */
  slotDate: string;
  onPick: (offer: PickedOffer) => void;
  onClose: () => void;
}) {
  const label = ITEM_TYPE_LABEL[ctx.type];
  const isTransport = ctx.type === 'transport';

  const [status, setStatus] = useState<Status>('idle');
  const [offers, setOffers] = useState<ApiOffer[]>([]);

  // Free-text search (accommodation / activity).
  const [query, setQuery] = useState('');

  // Structured transport search.
  const [origin, setOrigin] = useState<Port | null>(null);
  const [destination, setDestination] = useState<Port | null>(null);
  const [date, setDate] = useState(slotDate);
  const [adults, setAdults] = useState(party.adults);
  const [children, setChildren] = useState(party.children);
  const [infants, setInfants] = useState(party.infants);
  const [childAges, setChildAges] = useState<number[]>(party.childAges ?? Array(party.children).fill(8));

  const fetchOffers = useCallback(async (urlSuffix: string) => {
    setStatus('loading');
    try {
      const res = await fetch(`/api/search?${urlSuffix}`);
      if (!res.ok) {
        setStatus('error');
        return;
      }
      const data = (await res.json()) as { offers: ApiOffer[] };
      setOffers(data.offers);
      setStatus(data.offers.length === 0 ? 'empty' : 'results');
    } catch {
      setStatus('error');
    }
  }, []);

  const runText = useCallback(
    (q: string) => void fetchOffers(`type=${ctx.type}&q=${encodeURIComponent(q)}`),
    [ctx.type, fetchOffers],
  );

  const canSearchTransport = Boolean(origin && destination && date);

  const runTransport = useCallback(() => {
    if (!origin || !destination || !date) return;
    const params = new URLSearchParams({
      type: 'transport',
      origin: origin.code,
      destination: destination.code,
      date,
      adults: String(adults),
      children: String(children),
      infants: String(infants),
    });
    const ages = childAges.slice(0, children).filter((n) => Number.isFinite(n));
    if (ages.length) params.set('childAges', ages.join(','));
    void fetchOffers(params.toString());
  }, [origin, destination, date, adults, children, infants, childAges, fetchOffers]);

  // Reset the panel whenever the slot (day/type) changes. Transport starts idle
  // (the agent must fill the form); free-text types auto-search to show all.
  useEffect(() => {
    setOffers([]);
    if (isTransport) {
      setOrigin(null);
      setDestination(null);
      setDate(slotDate);
      setAdults(party.adults);
      setChildren(party.children);
      setInfants(party.infants);
      setChildAges(party.childAges ?? Array(party.children).fill(8));
      setStatus('idle');
    } else {
      setQuery('');
      runText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.dayIndex, ctx.type]);

  const setChildCount = (n: number) => {
    const next = Math.max(0, n);
    setChildren(next);
    setChildAges((prev) => {
      const copy = prev.slice(0, next);
      while (copy.length < next) copy.push(8);
      return copy;
    });
  };

  return (
    <aside
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--panel)',
        borderLeft: '1px solid var(--line)',
      }}
    >
      <header style={{ padding: '16px 20px', borderBottom: '1px solid var(--line)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 13, color: 'var(--muted)' }}>Day {ctx.dayIndex + 1}</div>
          <div style={{ fontWeight: 600 }}>Add {label}</div>
        </div>
        <button onClick={onClose} style={iconBtn} aria-label="Close search">✕</button>
      </header>

      {isTransport ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runTransport();
          }}
          style={{ padding: '12px 20px', borderBottom: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <PortAutocomplete label="From" value={origin} onChange={setOrigin} placeholder="Departure port" />
          <PortAutocomplete label="To" value={destination} onChange={setDestination} placeholder="Arrival port" />
          <div>
            <label style={fieldLabel}>Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={input} />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Stepper label="Adults" value={adults} min={1} onChange={setAdults} />
            <Stepper label="Children" value={children} min={0} onChange={setChildCount} />
            <Stepper label="Infants" value={infants} min={0} onChange={setInfants} />
          </div>

          {children > 0 && (
            <div>
              <label style={fieldLabel}>Child ages</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {Array.from({ length: children }).map((_, i) => (
                  <input
                    key={i}
                    type="number"
                    min={0}
                    max={17}
                    value={childAges[i] ?? 8}
                    aria-label={`Child ${i + 1} age`}
                    onChange={(e) =>
                      setChildAges((prev) => {
                        const copy = [...prev];
                        copy[i] = Number(e.target.value);
                        return copy;
                      })
                    }
                    style={{ ...input, width: 64 }}
                  />
                ))}
              </div>
            </div>
          )}

          <button type="submit" disabled={!canSearchTransport} style={canSearchTransport ? primaryBtn : disabledBtn}>
            Search ferries
          </button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runText(query);
          }}
          style={{ padding: '12px 20px', borderBottom: '1px solid var(--line)', display: 'flex', gap: 8 }}
        >
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${label.toLowerCase()}…`}
            style={input}
          />
          <button type="submit" style={primaryBtn}>Search</button>
        </form>
      )}

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px' }}>
        {status === 'idle' && (
          <StateBox title="Search live ferries" body="Pick a departure port, arrival port and date, then search. Or add a leg manually below." />
        )}

        {status === 'loading' && <Skeletons />}

        {status === 'error' && (
          <StateBox
            title="Provider isn’t responding"
            body="Retry the search, or add this item manually below."
            action={
              <button onClick={() => (isTransport ? runTransport() : runText(query))} style={primaryBtn}>
                Retry
              </button>
            }
          />
        )}

        {status === 'empty' && (
          <StateBox
            title="No results"
            body={isTransport ? 'No sailings matched that route and date. Try another date, or add manually below.' : `Nothing matched “${query}”. Try a different term, or add manually below.`}
          />
        )}

        {status === 'results' &&
          offers.map((o) => (
            <button
              key={o.ref.token}
              onClick={() => onPick({ title: o.title, subtitle: o.subtitle, netMinor: o.netMinor })}
              style={offerCard}
            >
              <div style={{ fontWeight: 600 }}>{o.title}</div>
              <div style={{ color: 'var(--muted)', fontSize: 13 }}>{o.subtitle}</div>
              <div style={{ marginTop: 6, fontSize: 13 }}>
                net {formatMoney({ amount: o.netMinor, currency })}
              </div>
            </button>
          ))}
      </div>

      <ManualEntry currency={currency} onAdd={onPick} />
    </aside>
  );
}

function Stepper({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (n: number) => void }) {
  return (
    <div style={{ flex: 1 }}>
      <label style={fieldLabel}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button type="button" aria-label={`Decrease ${label.toLowerCase()}`} onClick={() => onChange(Math.max(min, value - 1))} style={stepBtn}>−</button>
        <span style={{ minWidth: 16, textAlign: 'center', fontSize: 14 }}>{value}</span>
        <button type="button" aria-label={`Increase ${label.toLowerCase()}`} onClick={() => onChange(value + 1)} style={stepBtn}>+</button>
      </div>
    </div>
  );
}

function ManualEntry({ currency, onAdd }: { currency: string; onAdd: (o: PickedOffer) => void }) {
  const [title, setTitle] = useState('');
  const [price, setPrice] = useState('');

  const submit = () => {
    const euros = Number(price);
    if (!title.trim() || !Number.isFinite(euros) || euros < 0) return;
    onAdd({ title: title.trim(), netMinor: Math.round(euros * 100) });
    setTitle('');
    setPrice('');
  };

  return (
    <div style={{ borderTop: '1px solid var(--line)', padding: '12px 20px' }}>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>Manual entry (always available)</div>
      <div style={{ display: 'flex', gap: 8 }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Description" style={{ ...input, flex: 2 }} />
        <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder={`net (${currency})`} inputMode="decimal" style={{ ...input, flex: 1 }} />
        <button onClick={submit} style={primaryBtn}>Add</button>
      </div>
    </div>
  );
}

function Skeletons() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {[0, 1, 2].map((i) => (
        <div key={i} style={{ height: 64, borderRadius: 10, background: 'linear-gradient(90deg,#1b2440,#222d4f,#1b2440)' }} />
      ))}
    </div>
  );
}

function StateBox({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <div style={{ textAlign: 'center', padding: '24px 8px', color: 'var(--muted)' }}>
      <div style={{ fontWeight: 600, color: 'var(--text)' }}>{title}</div>
      <div style={{ fontSize: 13, margin: '6px 0 12px' }}>{body}</div>
      {action}
    </div>
  );
}

const input: React.CSSProperties = {
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 8,
  color: 'var(--text)',
  padding: '8px 10px',
  fontSize: 14,
  width: '100%',
};
const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  color: 'var(--muted)',
  marginBottom: 4,
};
const primaryBtn: React.CSSProperties = {
  background: 'var(--accent)',
  border: 'none',
  borderRadius: 8,
  color: '#fff',
  padding: '8px 14px',
  fontWeight: 600,
  cursor: 'pointer',
};
const disabledBtn: React.CSSProperties = {
  ...primaryBtn,
  background: '#2a3550',
  color: 'var(--muted)',
  cursor: 'not-allowed',
};
const iconBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--muted)',
  cursor: 'pointer',
  fontSize: 16,
};
const stepBtn: React.CSSProperties = {
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 6,
  color: 'var(--text)',
  width: 28,
  height: 28,
  cursor: 'pointer',
  fontSize: 16,
  lineHeight: 1,
};
const offerCard: React.CSSProperties = {
  display: 'block',
  width: '100%',
  textAlign: 'left',
  background: '#0e1426',
  border: '1px solid var(--line)',
  borderRadius: 10,
  padding: '12px 14px',
  marginBottom: 10,
  color: 'var(--text)',
  cursor: 'pointer',
};
