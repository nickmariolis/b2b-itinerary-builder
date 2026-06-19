import { Builder } from '@/components/Builder';
import { requireSession } from '@/server/auth';

// Auth-gated workspace. requireSession redirects to /login when there is no
// valid session; the builder gets the user's email for display + the save flow.
export const dynamic = 'force-dynamic';

export default function BuilderPage() {
  const session = requireSession();
  return <Builder userEmail={session.email} />;
}
