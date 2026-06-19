import { describe, it, expect, beforeAll } from 'vitest';

beforeAll(() => {
  process.env.AUTH_SECRET = 'test-secret-deadbeef';
});

describe('session token', () => {
  it('round-trips a valid session', async () => {
    const { encodeSession, decodeSession } = await import('./session');
    const user = { userId: 'u1', tenantId: 't1', role: 'agent' as const, email: 'a@b.eu' };
    expect(decodeSession(encodeSession(user))).toEqual(user);
  });

  it('rejects a tampered token', async () => {
    const { encodeSession, decodeSession } = await import('./session');
    const token = encodeSession({ userId: 'u1', tenantId: 't1', role: 'admin', email: 'a@b.eu' });
    const [body] = token.split('.');
    expect(decodeSession(`${body}.deadbeef`)).toBeNull();
    expect(decodeSession('garbage')).toBeNull();
  });

  it('rejects an expired token', async () => {
    const { encodeSession, decodeSession } = await import('./session');
    const expired = encodeSession({ userId: 'u1', tenantId: 't1', role: 'agent', email: 'a@b.eu' }, -1);
    expect(decodeSession(expired)).toBeNull();
  });
});

describe('password hashing', () => {
  it('verifies a correct password and rejects a wrong one', async () => {
    const { hashPassword, verifyPassword } = await import('./password');
    const stored = hashPassword('correct horse');
    expect(verifyPassword('correct horse', stored)).toBe(true);
    expect(verifyPassword('wrong', stored)).toBe(false);
  });

  it('rejects malformed stored hashes', async () => {
    const { verifyPassword } = await import('./password');
    expect(verifyPassword('x', 'not-a-valid-hash')).toBe(false);
  });
});
