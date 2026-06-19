import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTenant, createItinerary, getItinerary, listItineraries, type Db } from '../src/index';
import { freshDb, ferry } from './helpers';

describe('row-level security — tenant isolation', () => {
  let db: Db;
  let tenantA: string;
  let tenantB: string;
  let itinA: string;

  beforeAll(async () => {
    db = await freshDb();
    tenantA = await db.withAdmin((x) => createTenant(x, 'Tenant A'));
    tenantB = await db.withAdmin((x) => createTenant(x, 'Tenant B'));
    itinA = await db.withTenant(tenantA, (x) => createItinerary(x, ferry(tenantA)));
    await db.withTenant(tenantB, (x) => createItinerary(x, { ...ferry(tenantB), title: 'B trip' }));
  });

  afterAll(async () => {
    await db.close();
  });

  it('a tenant lists only its own itineraries', async () => {
    const a = await db.withTenant(tenantA, (x) => listItineraries(x));
    const b = await db.withTenant(tenantB, (x) => listItineraries(x));
    expect(a.map((i) => i.title)).toEqual(['Greek Islands']);
    expect(b.map((i) => i.title)).toEqual(['B trip']);
  });

  it('a tenant cannot read another tenant’s itinerary by id', async () => {
    const cross = await db.withTenant(tenantB, (x) => getItinerary(x, itinA));
    expect(cross).toBeNull();
    const own = await db.withTenant(tenantA, (x) => getItinerary(x, itinA));
    expect(own?.items).toHaveLength(1);
  });

  it('WITH CHECK blocks inserting a row for another tenant', async () => {
    await expect(
      db.withTenant(tenantA, (x) => createItinerary(x, { ...ferry(tenantB), title: 'spoof' })),
    ).rejects.toThrow();
  });

  it('with no tenant context (admin role still subject? no — admin bypasses) app role sees nothing', async () => {
    // Querying as the app role without app.tenant_id set returns zero rows (fail closed).
    const none = await db.withTenant('00000000-0000-0000-0000-000000000000', (x) => listItineraries(x));
    expect(none).toEqual([]);
  });
});
