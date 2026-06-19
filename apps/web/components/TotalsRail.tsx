'use client';

import type { PricingResult } from '@b2b/pricing';
import { formatMoney } from '@/lib/format';

const WARNING_TEXT: Record<string, string> = {
  MISSING_MARKUP: 'Some items have no markup rule — set one to price them.',
  BELOW_NET: 'An overridden price is below net cost.',
};

export function TotalsRail({ result, showMargin }: { result: PricingResult; showMargin: boolean }) {
  return (
    <div
      style={{
        position: 'sticky',
        bottom: 0,
        borderTop: '1px solid var(--line)',
        background: 'var(--panel)',
        padding: '14px 24px',
        display: 'flex',
        alignItems: 'center',
        gap: 24,
        flexWrap: 'wrap',
      }}
    >
      <div style={{ display: 'flex', gap: 24, alignItems: 'baseline' }}>
        {showMargin && (
          <>
            <Figure label="Net" value={formatMoney(result.totals.net)} muted />
            <Figure label="Markup" value={formatMoney(result.totals.markup)} muted />
          </>
        )}
        <Figure label="Sell total" value={formatMoney(result.totals.sell)} big />
      </div>

      {!result.complete && (
        <span style={badge('#3a2a12', '#f6b66b')}>Incomplete</span>
      )}
      {result.warnings.map((w) => (
        <span key={w} title={WARNING_TEXT[w]} style={badge('#3a1820', '#ff8aa0')}>
          {w}
        </span>
      ))}
    </div>
  );
}

function Figure({ label, value, muted, big }: { label: string; value: string; muted?: boolean; big?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: 11, color: 'var(--muted)', textTransform: 'uppercase', letterSpacing: 0.5 }}>{label}</div>
      <div style={{ fontSize: big ? 22 : 15, fontWeight: big ? 700 : 500, color: muted ? 'var(--muted)' : 'var(--text)' }}>
        {value}
      </div>
    </div>
  );
}

function badge(bg: string, fg: string): React.CSSProperties {
  return { background: bg, color: fg, borderRadius: 999, padding: '4px 10px', fontSize: 12, fontWeight: 600 };
}
