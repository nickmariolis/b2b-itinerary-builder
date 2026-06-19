import { renderToBuffer } from '@react-pdf/renderer';
import { hashToken } from '@b2b/db';
import type { ClientProposal } from '@b2b/proposal';
import { ProposalDocument } from '@/components/ProposalPdf';
import { sampleProposal } from '@/lib/sample-proposal';
import { getDb } from '@/server/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /p/:token/pdf — render the proposal to PDF (React-PDF, PLAN.md gate D4).
export async function GET(_req: Request, { params }: { params: { token: string } }) {
  const db = getDb();
  let proposal: ClientProposal;

  if (db) {
    const payload = (await db.getPublicProposal(hashToken(params.token))) as ClientProposal | null;
    if (!payload) return new Response('Not found', { status: 404 });
    proposal = payload;
  } else {
    proposal = sampleProposal();
  }

  const buffer = await renderToBuffer(ProposalDocument({ proposal }));
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="proposal.pdf"',
    },
  });
}
