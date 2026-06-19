import { createHmac, timingSafeEqual } from 'node:crypto';

export interface SessionUser {
  userId: string;
  tenantId: string;
  role: 'admin' | 'agent';
  email: string;
}

export const SESSION_COOKIE = 'b2b_session';
const DEFAULT_TTL_SEC = 60 * 60 * 24 * 7; // 7 days

function secret(): string {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error('AUTH_SECRET is not set');
  return s;
}

function sign(body: string): string {
  return createHmac('sha256', secret()).update(body).digest('base64url');
}

/** Encode a signed, self-contained session token (body.signature). */
export function encodeSession(user: SessionUser, ttlSec = DEFAULT_TTL_SEC): string {
  const payload = { ...user, exp: Math.floor(Date.now() / 1000) + ttlSec };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** Verify signature + expiry. Returns the session user or null. */
export function decodeSession(token: string): SessionUser | null {
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;

  const expectedSig = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as SessionUser & { exp: number };
    if (typeof p.exp !== 'number' || p.exp * 1000 < Date.now()) return null;
    return { userId: p.userId, tenantId: p.tenantId, role: p.role, email: p.email };
  } catch {
    return null;
  }
}
