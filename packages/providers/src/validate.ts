import { z } from 'zod';
import { type Offer, ProviderError } from './types';

const moneySchema = z.object({ amount: z.number().int(), currency: z.string().min(1) });

/** Shape a raw provider response is expected to conform to before normalization. */
export const rawOfferSchema = z.object({
  provider: z.string().min(1),
  token: z.string().min(1),
  type: z.enum(['transport', 'accommodation', 'activity']),
  title: z.string().min(1),
  subtitle: z.string().optional(),
  net: moneySchema,
  base: moneySchema,
  taxes: moneySchema.optional(),
  fees: moneySchema.optional(),
  commission: moneySchema.optional(),
  validUntil: z.string().min(1),
});

export type RawOffer = z.infer<typeof rawOfferSchema>;

/**
 * Validate a raw provider response at the adapter edge and normalize it. Fails
 * closed: a malformed/partial response throws ProviderError('invalid_response')
 * instead of producing an undefined-priced offer (PLAN.md #5.2 / #5.3).
 */
export function normalizeOffer(raw: unknown): Offer {
  const parsed = rawOfferSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ProviderError('invalid_response', parsed.error.message);
  }
  const r = parsed.data;
  return {
    provider: r.provider,
    ref: { provider: r.provider, token: r.token },
    type: r.type,
    title: r.title,
    subtitle: r.subtitle,
    net: r.net,
    price: { base: r.base, taxes: r.taxes, fees: r.fees },
    commission: r.commission,
    validUntil: r.validUntil,
  };
}
