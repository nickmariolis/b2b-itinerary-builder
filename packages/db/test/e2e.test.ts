import { describe, it, expect } from 'vitest';
import {
  createTenant,
  createUser,
  createItinerary,
  createProposal,
  hashToken,
} from '../src/index';
import { freshDb, ferry } from './helpers';

// Mirrors the web server flow: log in by email -> derive tenant from the looked-up
// user (never client input) -> withTenant write -> public read by token.
describe('end-to-end: login lookup → tenant-scoped write → public read', () => {
  it('publishes a proposal resolvable by its token, scoped to the user tenant', async () => {
    const db = await freshDb();
    const tenant = await db.withAdmin((x) => createTenant(x, 'Aegean DMC'));
    await db.withAdmin((x) =>
      createUser(x, { tenantId: tenant, email: 'agent@aegean.eu', role: 'agent', passwordHash: 'scrypt$x$y' }),
    );

    // server: login lookup
    const user = await db.findUserForLogin('agent@aegean.eu');
    expect(user?.tenantId).toBe(tenant);

    const payload = { meta: { title: 'Trip', branding: { agencyName: 'Aegean DMC', accentColor: '#2a9d8f' } }, currency: 'EUR', days: [], totals: { total: { amount: 9890, currency: 'EUR' }, complete: true } };

    // server: writes scoped to the tenant resolved from the session/user
    const token = await db.withTenant(user!.tenantId, async (x) => {
      const itineraryId = await createItinerary(x, ferry(user!.tenantId));
      const created = await createProposal(x, { tenantId: user!.tenantId, itineraryId, payload });
      return created.token;
    });

    // public route: resolve by hashed token
    expect(await db.getPublicProposal(hashToken(token))).toEqual(payload);

    await db.close();
  });
});
