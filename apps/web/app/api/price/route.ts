import { NextResponse } from 'next/server';
import type { PricingInput } from '@b2b/pricing';
import { PricingError } from '@b2b/pricing';
import { quote } from '@/server/services/pricing-service';

// POST /api/price — compute a quote from a PricingInput body.
// Thin proxy over the pricing service; validation hardening comes later.
export async function POST(req: Request) {
  let input: PricingInput;
  try {
    input = (await req.json()) as PricingInput;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    return NextResponse.json(quote(input));
  } catch (err) {
    if (err instanceof PricingError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    throw err;
  }
}
