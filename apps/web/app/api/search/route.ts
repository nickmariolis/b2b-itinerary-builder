import { NextResponse } from 'next/server';
import { ProviderError, type ItemType, type Offer } from '@b2b/providers';
import { searchInventory } from '@/server/providers';
import { isCompleteTransportQuery, parseTransportParams } from '@/lib/search-params';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TYPES: ItemType[] = ['transport', 'accommodation', 'activity'];

const toApiOffers = (offers: Offer[]) =>
  offers.map((o) => ({
    ref: o.ref,
    title: o.title,
    subtitle: o.subtitle,
    netMinor: o.net.amount,
    currency: o.net.currency,
    validUntil: o.validUntil,
  }));

// GET /api/search — runs the provider behind timeout/retry/circuit-breaker and
// returns normalized, sell-agnostic offers.
//
//   transport:               ?type=transport&origin=PIR&destination=JTR&date=2026-07-01
//                            &adults=2&children=1&infants=0&childAges=8
//   accommodation/activity:  ?type=accommodation&q=santorini   (free text)
export async function GET(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get('type');

  if (!type || !TYPES.includes(type as ItemType)) {
    return NextResponse.json({ error: 'Unknown search type' }, { status: 400 });
  }

  try {
    if (type === 'transport') {
      const tq = parseTransportParams(url.searchParams);
      // Not enough to call the provider — the client gates the button, but stay
      // defensive and return an empty result rather than a 400.
      if (!isCompleteTransportQuery(tq)) {
        return NextResponse.json({ offers: [] });
      }
      const offers = await searchInventory('transport', tq);
      return NextResponse.json({ offers: toApiOffers(offers) });
    }

    const q = url.searchParams.get('q') ?? '';
    const offers = await searchInventory(type as ItemType, { text: q });
    return NextResponse.json({ offers: toApiOffers(offers) });
  } catch (err) {
    const code = err instanceof ProviderError ? err.code : 'provider_error';
    return NextResponse.json({ error: code }, { status: 502 });
  }
}
