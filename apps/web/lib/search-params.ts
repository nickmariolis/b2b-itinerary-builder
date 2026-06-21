// Pure parser for the transport branch of GET /api/search. Kept out of the
// route handler so it's unit-testable without constructing a Next request.

import type { Pax } from '@b2b/providers';

export interface TransportSearchInput {
  origin?: string;
  destination?: string;
  date?: string;
  pax: Pax;
}

function toInt(v: string | null, fallback = 0): number {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}

/** Parse origin/destination/date + pax from the search query string. */
export function parseTransportParams(sp: URLSearchParams): TransportSearchInput {
  const origin = sp.get('origin')?.trim() || undefined;
  const destination = sp.get('destination')?.trim() || undefined;
  const date = sp.get('date')?.trim() || undefined;

  const adults = Math.max(1, toInt(sp.get('adults'), 1)); // always ≥1 traveller
  const children = toInt(sp.get('children'));
  const infants = toInt(sp.get('infants'));
  const childAges = (sp.get('childAges') ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => Number(s))
    .filter((n) => Number.isInteger(n) && n >= 0);

  const pax: Pax = { adults, children, infants, ...(childAges.length ? { childAges } : {}) };
  return { origin, destination, date, pax };
}

/** True when enough is present to call the transport provider (else show empty). */
export function isCompleteTransportQuery(q: TransportSearchInput): boolean {
  return Boolean(q.origin && q.destination && q.date);
}
