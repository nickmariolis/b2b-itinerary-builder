import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createTenant, createUser, type Db } from '../src/index';
import { freshDb } from './helpers';

describe('auth — user provisioning and login lookup', () => {
  let db: Db;
  let tenant: string;

  beforeAll(async () => {
    db = await freshDb();
    tenant = await db.withAdmin((x) => createTenant(x, 'Auth Tenant'));
    await db.withAdmin((x) =>
      createUser(x, { tenantId: tenant, email: 'Agent@Aegean.eu', role: 'agent', passwordHash: 'scrypt$abc$def' }),
    );
  });
  afterAll(async () => {
    await db.close();
  });

  it('finds a user by email, case-insensitively, with tenant + role', async () => {
    const user = await db.findUserForLogin('agent@aegean.eu');
    expect(user).not.toBeNull();
    expect(user).toMatchObject({ tenantId: tenant, role: 'agent', email: 'Agent@Aegean.eu', passwordHash: 'scrypt$abc$def' });
  });

  it('returns null for an unknown email', async () => {
    expect(await db.findUserForLogin('nobody@example.com')).toBeNull();
  });
});
