import Link from 'next/link';
import type { Money } from '@b2b/pricing';
import { quote } from '@/server/services/pricing-service';
import { formatMoney as fmt } from '@/lib/format';

const eur = (amount: number): Money => ({ amount, currency: 'EUR' });

// Server Component: renders a sample priced itinerary straight from the service
// layer (no client JS). Proves the topology: page -> service -> @b2b/pricing.
export default function Home() {
  const result = quote({
    currency: 'EUR',
    party: { adults: 2, children: 0, infants: 0 },
    items: [
      { id: 'ferry-ath-jtr', type: 'transport', netCost: eur(8600) },
      { id: 'hotel-jtr-3n', type: 'accommodation', netCost: eur(42000) },
      { id: 'tour-caldera', type: 'activity', netCost: eur(12000) },
    ],
    markupRules: [
      { id: 'global-15', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
    ],
  });

  return (
    <main style={{ maxWidth: 760, margin: '0 auto', padding: '48px 24px' }}>
      <h1 style={{ margin: 0, fontSize: 28 }}>B2B Itinerary Builder</h1>
      <p style={{ color: 'var(--muted)', marginTop: 8 }}>
        Next.js 14 skeleton. Sample quote computed server-side via{' '}
        <code>@b2b/pricing</code> (M1).
      </p>

      <p style={{ marginTop: 16 }}>
        <Link
          href="/builder"
          style={{ display: 'inline-block', background: 'var(--accent)', color: '#fff', padding: '10px 16px', borderRadius: 8, textDecoration: 'none', fontWeight: 600 }}
        >
          Open the itinerary builder →
        </Link>
      </p>

      <section
        style={{
          marginTop: 32,
          background: 'var(--panel)',
          border: '1px solid var(--line)',
          borderRadius: 12,
          overflow: 'hidden',
        }}
      >
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
          <thead>
            <tr style={{ textAlign: 'left', color: 'var(--muted)' }}>
              <th style={{ padding: '12px 16px' }}>Item</th>
              <th style={{ padding: '12px 16px' }}>Type</th>
              <th style={{ padding: '12px 16px', textAlign: 'right' }}>Net</th>
              <th style={{ padding: '12px 16px', textAlign: 'right' }}>Sell</th>
            </tr>
          </thead>
          <tbody>
            {result.items.map((item) => (
              <tr key={item.id} style={{ borderTop: '1px solid var(--line)' }}>
                <td style={{ padding: '12px 16px' }}>{item.id}</td>
                <td style={{ padding: '12px 16px', color: 'var(--muted)' }}>{item.type}</td>
                <td style={{ padding: '12px 16px', textAlign: 'right' }}>{fmt(item.netCost)}</td>
                <td style={{ padding: '12px 16px', textAlign: 'right' }}>{fmt(item.sell)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr style={{ borderTop: '1px solid var(--line)', fontWeight: 600 }}>
              <td style={{ padding: '12px 16px' }} colSpan={2}>
                Total {result.complete ? '' : '(incomplete)'}
              </td>
              <td style={{ padding: '12px 16px', textAlign: 'right' }}>{fmt(result.totals.net)}</td>
              <td style={{ padding: '12px 16px', textAlign: 'right' }}>{fmt(result.totals.sell)}</td>
            </tr>
          </tfoot>
        </table>
      </section>

      <p style={{ color: 'var(--muted)', marginTop: 24, fontSize: 13 }}>
        Net/markup never reach the client proposal — only sell prices do. The builder UI,
        live provider search, and proposals are upcoming milestones (see{' '}
        <code>docs/PLAN.md</code>). Try the API: <code>POST /api/price</code>.
      </p>
    </main>
  );
}
