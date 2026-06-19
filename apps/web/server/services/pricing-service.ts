import { priceItinerary, type PricingInput, type PricingResult } from '@b2b/pricing';

// Phase-1 service layer (single Next.js app topology — PLAN.md gate D3).
// Route Handlers and Server Components call services; services own the business
// logic and, later, the data access. This is the future home of the VoyagerX
// markup-rule loader that maps extranet config -> @b2b/pricing MarkupRule[].
export function quote(input: PricingInput): PricingResult {
  return priceItinerary(input);
}
