import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { hashToken } from '@b2b/db';
import type { ClientProposal } from '@b2b/proposal';
import { ProposalView } from '@/components/ProposalView';
import { sampleProposal } from '@/lib/sample-proposal';
import { getDb } from '@/server/db';

// Public, no-auth route (PLAN.md §6 / #4). Never index — these links carry
// traveller details and get shared over email/chat.
export const metadata: Metadata = { robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function PublicProposalPage({ params }: { params: { token: string } }) {
  const db = getDb();

  if (db) {
    // Look up by token HASH; the raw token never hits the database.
    const payload = (await db.getPublicProposal(hashToken(params.token))) as ClientProposal | null;
    if (!payload) notFound(); // generic 404 — no expired/not-found oracle
    return <ProposalView proposal={payload} pdfHref="./pdf" />;
  }

  // No database configured (local/dev): show a representative sample.
  return <ProposalView proposal={sampleProposal()} pdfHref="./pdf" />;
}
