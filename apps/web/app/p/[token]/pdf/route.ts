import { renderToBuffer } from '@react-pdf/renderer';
import { ProposalDocument } from '@/components/ProposalPdf';
import { sampleProposal } from '@/lib/sample-proposal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /p/:token/pdf — render the proposal to a PDF (React-PDF, PLAN.md gate D4).
// No persistence yet, so it renders the sample proposal.
export async function GET() {
  const buffer = await renderToBuffer(ProposalDocument({ proposal: sampleProposal() }));
  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': 'inline; filename="proposal.pdf"',
    },
  });
}
