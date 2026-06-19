import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTenant, createItinerary, getItinerary, updateItinerary, ConcurrencyError, type Db } from '../src/index';
import { freshDb, ferry } from './helpers';

describe('itinerary repository', () => {
  let db: Db;
  let tenant: string;

  beforeAll(async () => {
    db = await freshDb();
    tenant = await db.withAdmin((x) => createTenant(x, 'Repo Tenant'));
  });
  afterAll(async () => {
    await db.close();
  });

  it('persists items and reads them back', async () => {
    const id = await db.withTenant(tenant, (x) => createItinerary(x, ferry(tenant)));
    const got = await db.withTenant(tenant, (x) => getItinerary(x, id));
    expect(got?.title).toBe('Greek Islands');
    expect(got?.items[0]).toMatchObject({ type: 'transport', netCostAmount: 8600, netCostCurrency: 'EUR' });
    expect(got?.version).toBe(1);
  });

  it('bumps version on update', async () => {
    const id = await db.withTenant(tenant, (x) => createItinerary(x, ferry(tenant)));
    const v = await db.withTenant(tenant, (x) => updateItinerary(x, id, { status: 'proposed' }, 1));
    expect(v).toBe(2);
    const got = await db.withTenant(tenant, (x) => getItinerary(x, id));
    expect(got?.status).toBe('proposed');
  });

  it('rejects a stale-version update (optimistic concurrency)', async () => {
    const id = await db.withTenant(tenant, (x) => createItinerary(x, ferry(tenant)));
    await db.withTenant(tenant, (x) => updateItinerary(x, id, { title: 'v2' }, 1));
    await expect(
      db.withTenant(tenant, (x) => updateItinerary(x, id, { title: 'conflict' }, 1)),
    ).rejects.toBeInstanceOf(ConcurrencyError);
  });
});
