import type { ClientProposal, ProposalLineItem } from '@b2b/proposal';
import { formatMoney } from '@/lib/format';

// Presentational, server-renderable (no hooks). Receives a ClientProposal, which
// by type cannot contain net cost or markup — only sell prices reach this view.
export function ProposalView({ proposal, pdfHref }: { proposal: ClientProposal; pdfHref?: string }) {
  const accent = proposal.meta.branding.accentColor;
  const dates = formatDateRange(proposal.meta.dateFrom, proposal.meta.dateTo);

  return (
    <main style={{ background: '#fff', color: '#15202b', minHeight: '100dvh' }}>
      <div style={{ maxWidth: 720, margin: '0 auto', padding: '0 20px 64px' }}>
        {/* Hero */}
        <header style={{ borderBottom: `3px solid ${accent}`, padding: '40px 0 24px', marginBottom: 32 }}>
          <div style={{ fontWeight: 800, letterSpacing: 2, color: accent, fontSize: 14 }}>
            {proposal.meta.branding.logoText ?? proposal.meta.branding.agencyName}
          </div>
          <h1 style={{ fontSize: 32, margin: '12px 0 6px', lineHeight: 1.15 }}>{proposal.meta.title}</h1>
          {dates && <div style={{ color: '#5b6b7b' }}>{dates}</div>}
          {proposal.meta.summary && <p style={{ color: '#3a4a5a', marginTop: 16 }}>{proposal.meta.summary}</p>}
        </header>

        {/* Day-by-day journey */}
        {proposal.days.map((day) => (
          <section key={day.dayIndex} style={{ marginBottom: 28 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
              <span style={{ background: accent, color: '#fff', borderRadius: 999, padding: '2px 12px', fontSize: 13, fontWeight: 700 }}>
                Day {day.dayIndex + 1}
              </span>
              <span style={{ height: 1, background: '#e6ebf0', flex: 1 }} />
            </div>
            {day.items.map((item, idx) => (
              <Line key={idx} item={item} />
            ))}
          </section>
        ))}

        {/* Total */}
        <section style={{ borderTop: '2px solid #15202b', marginTop: 8, paddingTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontWeight: 700, fontSize: 18 }}>Total</span>
          <span style={{ fontWeight: 800, fontSize: 24, color: accent }}>
            {proposal.totals.complete ? formatMoney(proposal.totals.total) : 'On request'}
          </span>
        </section>
        <p style={{ color: '#7a8a9a', fontSize: 12, marginTop: 8 }}>
          Prices per the package above, subject to availability at the time of booking.
        </p>

        {/* CTA */}
        <div style={{ display: 'flex', gap: 12, marginTop: 28, flexWrap: 'wrap' }}>
          <a href={`mailto:${encodeURIComponent(proposal.meta.branding.agencyName)}?subject=Accept proposal`} style={cta(accent, true)}>
            Accept this itinerary
          </a>
          <a href="mailto:?subject=Request changes" style={cta(accent, false)}>
            Request changes
          </a>
          {pdfHref && (
            <a href={pdfHref} style={{ ...cta(accent, false), marginLeft: 'auto' }}>
              Download PDF
            </a>
          )}
        </div>

        <footer style={{ marginTop: 48, color: '#9aa8b6', fontSize: 12 }}>
          Prepared by {proposal.meta.branding.agencyName}.
        </footer>
      </div>
    </main>
  );
}

function Line({ item }: { item: ProposalLineItem }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '10px 0', borderBottom: '1px solid #eef2f5', gap: 16 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 600 }}>{item.title}</div>
        {item.subtitle && <div style={{ color: '#7a8a9a', fontSize: 13 }}>{item.subtitle}</div>}
      </div>
      <div style={{ whiteSpace: 'nowrap', fontWeight: 600 }}>
        {item.price ? formatMoney(item.price) : 'On request'}
      </div>
    </div>
  );
}

function cta(accent: string, primary: boolean): React.CSSProperties {
  return {
    display: 'inline-block',
    padding: '11px 18px',
    borderRadius: 8,
    textDecoration: 'none',
    fontWeight: 700,
    fontSize: 14,
    background: primary ? accent : 'transparent',
    color: primary ? '#fff' : accent,
    border: `1.5px solid ${accent}`,
  };
}

function formatDateRange(from?: string, to?: string): string | null {
  if (!from) return null;
  const fmt = (s: string) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return to ? `${fmt(from)} – ${fmt(to)}` : fmt(from);
}
