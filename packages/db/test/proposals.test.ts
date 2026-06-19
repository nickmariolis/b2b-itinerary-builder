import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import {
  createTenant,
  createItinerary,
  createProposal,
  revokeProposal,
  hashToken,
  type Db,
} from '../src/index';
import { freshDb, ferry } from './helpers';

// A leak-free payload (sell only) — mirrors @b2b/proposal's ClientProposal shape.
const PAYLOAD = {
  meta: { title: 'Greek Islands', branding: { agencyName: 'Aegean DMC', accentColor: '#2a9d8f' } },
  currency: 'EUR',
  days: [{ dayIndex: 0, items: [{ title: 'Ferry', type: 'transport', price: { amount: 9890, currency: 'EUR' } }] }],
  totals: { total: { amount: 9890, currency: 'EUR' }, complete: true },
};

describe('proposal public access by hashed token', () => {
  let db: Db;
  let tenant: string;
  let itinerary: string;

  beforeAll(async () => {
    db = await freshDb();
    tenant = await db.withAdmin((x) => createTenant(x, 'Proposal Tenant'));
    itinerary = await db.withTenant(tenant, (x) => createItinerary(x, ferry(tenant)));
  });
  afterAll(async () => {
    await db.close();
  });

  it('resolves a live token to the stored leak-free payload', async () => {
    const { token } = await db.withTenant(tenant, (x) =>
      createProposal(x, { tenantId: tenant, itineraryId: itinerary, payload: PAYLOAD }),
    );
    const got = await db.getPublicProposal(hashToken(token));
    expect(got).toEqual(PAYLOAD);
    // and the payload carries no margin
    expect(JSON.stringify(got)).not.toContain('markup');
    expect(JSON.stringify(got)).not.toContain('netCost');
  });

  it('returns null for an unknown token', async () => {
    expect(await db.getPublicProposal(hashToken('nope'))).toBeNull();
  });

  it('returns null for an expired token (no oracle)', async () => {
    const { token } = await db.withTenant(tenant, (x) =>
      createProposal(x, { tenantId: tenant, itineraryId: itinerary, payload: PAYLOAD, ttlDays: -1 }),
    );
    expect(await db.getPublicProposal(hashToken(token))).toBeNull();
  });

  it('returns null after revocation', async () => {
    let token = '';
    await db.withTenant(tenant, async (x) => {
      const created = await createProposal(x, { tenantId: tenant, itineraryId: itinerary, payload: PAYLOAD });
      token = created.token;
      await revokeProposal(x, created.id);
    });
    expect(await db.getPublicProposal(hashToken(token))).toBeNull();
  });
});
