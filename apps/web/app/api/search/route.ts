import { NextResponse } from 'next/server';
import { ProviderError, type ItemType } from '@b2b/providers';
import { searchInventory } from '@/server/providers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TYPES: ItemType[] = ['transport', 'accommodation', 'activity'];

// GET /api/search?type=transport&q=santorini — runs the (mock) provider behind
// timeout/retry/circuit-breaker and returns normalized, sell-agnostic offers.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const type = url.searchParams.get('type');
  const q = url.searchParams.get('q') ?? '';

  if (!type || !TYPES.includes(type as ItemType)) {
    return NextResponse.json({ error: 'Unknown search type' }, { status: 400 });
  }

  try {
    const offers = await searchInventory(type as ItemType, q);
    return NextResponse.json({
      offers: offers.map((o) => ({
        ref: o.ref,
        title: o.title,
        subtitle: o.subtitle,
        netMinor: o.net.amount,
        currency: o.net.currency,
        validUntil: o.validUntil,
      })),
    });
  } catch (err) {
    const code = err instanceof ProviderError ? err.code : 'provider_error';
    return NextResponse.json({ error: code }, { status: 502 });
  }
}
