import { PGlite } from '@electric-sql/pglite';
import { createPgliteDb, type Db } from '../src/index';

/** Fresh in-memory PGlite database with migrations applied. */
export async function freshDb(): Promise<Db> {
  const db = createPgliteDb(new PGlite());
  await db.migrate();
  return db;
}

export const PARTY = { adults: 2, children: 0, infants: 0 };

export function ferry(tenantId: string) {
  return {
    tenantId,
    title: 'Greek Islands',
    currency: 'EUR',
    party: PARTY,
    items: [
      { dayIndex: 0, type: 'transport' as const, title: 'Piraeus → Santorini', netCostAmount: 8600, netCostCurrency: 'EUR' },
    ],
  };
}
