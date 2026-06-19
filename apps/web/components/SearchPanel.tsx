'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AddContext } from '@/lib/builder-types';
import { ITEM_TYPE_LABEL } from '@/lib/builder-types';
import { formatMoney } from '@/lib/format';

type Status = 'loading' | 'results' | 'empty' | 'error';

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
  onPick,
  onClose,
}: {
  ctx: AddContext;
  currency: string;
  onPick: (offer: PickedOffer) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<Status>('loading');
  const [offers, setOffers] = useState<ApiOffer[]>([]);
  const label = ITEM_TYPE_LABEL[ctx.type];

  const run = useCallback(
    async (q: string) => {
      setStatus('loading');
      try {
        const res = await fetch(`/api/search?type=${ctx.type}&q=${encodeURIComponent(q)}`);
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
    },
    [ctx.type],
  );

  // Re-search whenever the slot (day/type) changes.
  useEffect(() => {
    setQuery('');
    void run('');
  }, [ctx.dayIndex, ctx.type, run]);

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

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(query);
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

      <div style={{ flex: 1, overflowY: 'auto', padding: '12px 20px' }}>
        {status === 'loading' && <Skeletons />}

        {status === 'error' && (
          <StateBox
            title="Provider isn’t responding"
            body="Retry the search, or add this item manually below."
            action={<button onClick={() => void run(query)} style={primaryBtn}>Retry</button>}
          />
        )}

        {status === 'empty' && (
          <StateBox title="No results" body={`Nothing matched “${query}”. Try a different term, or add manually below.`} />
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
const primaryBtn: React.CSSProperties = {
  background: 'var(--accent)',
  border: 'none',
  borderRadius: 8,
  color: '#fff',
  padding: '8px 14px',
  fontWeight: 600,
  cursor: 'pointer',
};
const iconBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--muted)',
  cursor: 'pointer',
  fontSize: 16,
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
