import { NextResponse } from 'next/server';
import { createItinerary, createProposal } from '@b2b/db';
import { priceItinerary, type ItemType, type MarkupRule } from '@b2b/pricing';
import { buildProposal } from '@b2b/proposal';
import { getSession } from '@/server/auth';
import { getDb } from '@/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CURRENCY = 'EUR';
const PARTY = { adults: 2, children: 0, infants: 0 };

// Demo markup rules (per-tenant VoyagerX loader is a later milestone).
const DEMO_RULES: MarkupRule[] = [
  { id: 'global-15', scope: 'global', kind: 'percent', value: 1500, priority: 1, createdAt: '2026-01-01T00:00:00Z' },
];

interface SaveItem {
  dayIndex: number;
  type: ItemType;
  title: string;
  subtitle?: string;
  netCostAmount: number;
}

// POST /api/proposals — persist the itinerary + a published proposal, scoped to
// the authenticated user's tenant (resolved from the session, never the client).
export async function POST(req: Request) {
  const session = getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const db = getDb();
  if (!db) return NextResponse.json({ error: 'Database not configured' }, { status: 503 });

  const body = (await req.json()) as { title?: string; dateFrom?: string; dateTo?: string; items?: SaveItem[] };
  const items = body.items ?? [];
  if (items.length === 0) return NextResponse.json({ error: 'Add at least one item first.' }, { status: 400 });
  const title = body.title?.trim() || 'Itinerary';
  const dateFrom = body.dateFrom?.trim() || null;
  const dateTo = body.dateTo?.trim() || null;

  const token = await db.withTenant(session.tenantId, async (x) => {
    const itineraryId = await createItinerary(x, {
      tenantId: session.tenantId,
      title,
      currency: CURRENCY,
      party: PARTY,
      dateFrom,
      dateTo,
      items: items.map((i) => ({
        dayIndex: i.dayIndex,
        type: i.type,
        title: i.title,
        subtitle: i.subtitle ?? null,
        netCostAmount: i.netCostAmount,
        netCostCurrency: CURRENCY,
      })),
    });

    const pricing = priceItinerary({
      currency: CURRENCY,
      party: PARTY,
      items: items.map((i, idx) => ({ id: String(idx), type: i.type, netCost: { amount: i.netCostAmount, currency: CURRENCY } })),
      markupRules: DEMO_RULES,
      compositionMode: 'sequential',
    });

    const payload = buildProposal({
      meta: { title, branding: { agencyName: session.email, accentColor: '#2a9d8f' } },
      pricing,
      items: items.map((i, idx) => ({ id: String(idx), dayIndex: i.dayIndex, type: i.type, title: i.title, subtitle: i.subtitle })),
    });

    const created = await createProposal(x, { tenantId: session.tenantId, itineraryId, payload });
    return created.token;
  });

  return NextResponse.json({ url: `/p/${token}` });
}
