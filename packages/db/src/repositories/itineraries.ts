import {
  ConcurrencyError,
  type Executor,
  type ItineraryItemRow,
  type ItineraryRow,
  type ItineraryWithItems,
  type NewItinerary,
} from '../types';

interface ItineraryDbRow {
  id: string;
  tenant_id: string;
  title: string;
  status: 'draft' | 'proposed' | 'confirmed';
  currency: string;
  party: ItineraryRow['party'];
  date_from: string | null;
  date_to: string | null;
  version: number | string;
}

interface ItemDbRow {
  id: string;
  itinerary_id: string;
  day_index: number | string;
  type: ItineraryItemRow['type'];
  title: string;
  subtitle: string | null;
  net_cost_amount: number | string;
  net_cost_currency: string;
  price_lock_amount: number | string | null;
}

const mapItinerary = (r: ItineraryDbRow): ItineraryRow => ({
  id: r.id,
  tenantId: r.tenant_id,
  title: r.title,
  status: r.status,
  currency: r.currency,
  party: r.party,
  dateFrom: r.date_from,
  dateTo: r.date_to,
  version: Number(r.version),
});

const mapItem = (r: ItemDbRow): ItineraryItemRow => ({
  id: r.id,
  itineraryId: r.itinerary_id,
  dayIndex: Number(r.day_index),
  type: r.type,
  title: r.title,
  subtitle: r.subtitle,
  netCostAmount: Number(r.net_cost_amount),
  netCostCurrency: r.net_cost_currency,
  priceLockAmount: r.price_lock_amount === null ? null : Number(r.price_lock_amount),
});

export async function createItinerary(x: Executor, input: NewItinerary): Promise<string> {
  const { rows } = await x.query<{ id: string }>(
    `INSERT INTO itinerary (tenant_id, title, currency, party, date_from, date_to)
     VALUES ($1, $2, $3, $4::jsonb, $5, $6) RETURNING id`,
    [input.tenantId, input.title, input.currency, JSON.stringify(input.party), input.dateFrom ?? null, input.dateTo ?? null],
  );
  const id = rows[0]!.id;

  for (const item of input.items) {
    await x.query(
      `INSERT INTO itinerary_item
         (itinerary_id, tenant_id, day_index, type, title, subtitle, net_cost_amount, net_cost_currency, price_lock_amount)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [id, input.tenantId, item.dayIndex, item.type, item.title, item.subtitle ?? null, item.netCostAmount, item.netCostCurrency, item.priceLockAmount ?? null],
    );
  }
  return id;
}

export async function listItineraries(x: Executor): Promise<ItineraryRow[]> {
  const { rows } = await x.query<ItineraryDbRow>('SELECT * FROM itinerary ORDER BY updated_at DESC');
  return rows.map(mapItinerary);
}

export async function getItinerary(x: Executor, id: string): Promise<ItineraryWithItems | null> {
  const head = await x.query<ItineraryDbRow>('SELECT * FROM itinerary WHERE id = $1', [id]);
  if (head.rows.length === 0) return null;
  const items = await x.query<ItemDbRow>(
    'SELECT * FROM itinerary_item WHERE itinerary_id = $1 ORDER BY day_index, created_at',
    [id],
  );
  return { ...mapItinerary(head.rows[0]!), items: items.rows.map(mapItem) };
}

/** Optimistic update (#9): fails with ConcurrencyError if expectedVersion is stale. */
export async function updateItinerary(
  x: Executor,
  id: string,
  patch: { title?: string; status?: 'draft' | 'proposed' | 'confirmed' },
  expectedVersion: number,
): Promise<number> {
  const { rows } = await x.query<{ version: number | string }>(
    `UPDATE itinerary
        SET title = COALESCE($2, title),
            status = COALESCE($3, status),
            version = version + 1,
            updated_at = now()
      WHERE id = $1 AND version = $4
      RETURNING version`,
    [id, patch.title ?? null, patch.status ?? null, expectedVersion],
  );
  if (rows.length === 0) throw new ConcurrencyError();
  return Number(rows[0]!.version);
}
