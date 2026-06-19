import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { Executor } from '@b2b/db';
import { getDb } from '@/server/db';
import { SESSION_COOKIE, decodeSession, encodeSession, type SessionUser } from './session';

export type { SessionUser } from './session';

/** Read + verify the session from the cookie. Null if absent/invalid/expired. */
export function getSession(): SessionUser | null {
  const raw = cookies().get(SESSION_COOKIE)?.value;
  return raw ? decodeSession(raw) : null;
}

/** Require a session; redirect to /login otherwise. Use in server pages. */
export function requireSession(): SessionUser {
  const session = getSession();
  if (!session) redirect('/login');
  return session;
}

export function setSessionCookie(user: SessionUser): void {
  cookies().set(SESSION_COOKIE, encodeSession(user), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 60 * 60 * 24 * 7,
  });
}

export function clearSessionCookie(): void {
  cookies().delete(SESSION_COOKIE);
}

/**
 * Run a DB operation scoped to the authenticated user's tenant. The tenant id
 * comes from the verified session, NEVER from client input (eng review §2.1).
 */
export async function withSessionTenant<T>(fn: (x: Executor) => Promise<T>): Promise<T> {
  const session = requireSession();
  const db = getDb();
  if (!db) throw new Error('DATABASE_URL is not configured');
  return db.withTenant(session.tenantId, fn);
}
