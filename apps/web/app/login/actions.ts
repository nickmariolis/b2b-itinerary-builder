'use server';

import { redirect } from 'next/navigation';
import { getDb } from '@/server/db';
import { setSessionCookie } from '@/server/auth';
import { verifyPassword } from '@/server/auth/password';

export interface LoginState {
  error: string | null;
}

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  if (!email || !password) return { error: 'Email and password are required.' };

  const db = getDb();
  if (!db) return { error: 'Database is not configured (set DATABASE_URL).' };

  const user = await db.findUserForLogin(email);
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return { error: 'Invalid email or password.' };
  }

  setSessionCookie({ userId: user.id, tenantId: user.tenantId, role: user.role, email: user.email });
  redirect('/builder');
}
