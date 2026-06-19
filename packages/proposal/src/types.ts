import type { ItemType, Money, PricingResult } from '@b2b/pricing';

export interface ProposalBranding {
  agencyName: string;
  accentColor: string;
  /** Short text logo stand-in (real logo asset comes with tenant branding). */
  logoText?: string;
}

export interface ProposalMeta {
  title: string;
  dateFrom?: string;
  dateTo?: string;
  summary?: string;
  branding: ProposalBranding;
}

/** Descriptive item data the client may see. NO money — pricing is joined in. */
export interface ProposalItemInput {
  id: string;
  dayIndex: number;
  title: string;
  subtitle?: string;
  type: ItemType;
}

export interface BuildProposalArgs {
  meta: ProposalMeta;
  pricing: PricingResult;
  items: ProposalItemInput[];
}

/**
 * A single client-facing line. By construction this type has NO net cost and NO
 * markup field — only the sell price. The margin can never leak to the client
 * because the DTO physically cannot carry it (PLAN.md auto-decision #6).
 */
export interface ProposalLineItem {
  title: string;
  subtitle?: string;
  type: ItemType;
  /** Sell price only. Null if the item could not be priced. */
  price: Money | null;
}

export interface ProposalDay {
  dayIndex: number;
  items: ProposalLineItem[];
}

export interface ProposalTotals {
  /** Sell total only. Null if the itinerary is incomplete. */
  total: Money | null;
  complete: boolean;
}

export interface ClientProposal {
  meta: ProposalMeta;
  currency: string;
  days: ProposalDay[];
  totals: ProposalTotals;
}
