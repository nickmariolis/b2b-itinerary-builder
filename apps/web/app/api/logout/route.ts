import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/server/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  clearSessionCookie();
  return NextResponse.redirect(new URL('/login', req.url));
}
