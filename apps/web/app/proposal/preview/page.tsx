'use client';

import { useEffect, useState } from 'react';
import type { ClientProposal } from '@b2b/proposal';
import { ProposalView } from '@/components/ProposalView';
import { PROPOSAL_PREVIEW_KEY as PREVIEW_KEY } from '@/lib/builder-types';

// Dev preview of the proposal as it would look to the client, built from the
// current builder state (stashed in sessionStorage). The real public route is
// /p/[token]; this avoids needing persistence to see live builder output.
export default function ProposalPreviewPage() {
  const [proposal, setProposal] = useState<ClientProposal | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(PREVIEW_KEY);
      if (raw) setProposal(JSON.parse(raw) as ClientProposal);
    } catch {
      // ignore malformed preview payloads
    }
    setReady(true);
  }, []);

  if (!ready) return null;
  if (!proposal) {
    return (
      <main style={{ maxWidth: 520, margin: '80px auto', padding: 24, textAlign: 'center', color: 'var(--muted)' }}>
        <h1 style={{ color: 'var(--text)' }}>No proposal to preview</h1>
        <p>Open the builder, add some items, then choose “Preview proposal”.</p>
        <p><a href="/builder">← Back to the builder</a></p>
      </main>
    );
  }
  return <ProposalView proposal={proposal} />;
}
