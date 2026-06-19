import { ProposalView } from '@/components/ProposalView';
import { sampleProposal } from '@/lib/sample-proposal';

// Public proposal route (PLAN.md §6: GET /p/:publicToken). No persistence yet, so
// this renders a representative sample. When tokens land, look the proposal up by
// hashed token here; the rendered DTO is leak-free by construction (@b2b/proposal).
export default function PublicProposalPage({ params }: { params: { token: string } }) {
  void params.token;
  return <ProposalView proposal={sampleProposal()} pdfHref="./pdf" />;
}
