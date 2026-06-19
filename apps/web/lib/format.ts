import type { Money } from '@b2b/pricing';

/** Format integer minor units as a localized currency string. */
export function formatMoney(m: Money | null): string {
  if (!m) return '—';
  return new Intl.NumberFormat('en-IE', { style: 'currency', currency: m.currency }).format(
    m.amount / 100,
  );
}
