import {
  CircuitBreaker,
  createFeryhopperProvider,
  createMockProviders,
  withResilience,
  type ItemType,
  type Offer,
  type Pax,
  type Providers,
} from '@b2b/providers';
import { portByCode } from '@/lib/ports';

let cached: Providers | undefined;

/**
 * Server-side provider registry.
 *
 * Transport: uses FeryhopperTransportProvider when FERRYHOPPER_API_KEY is set;
 * falls back to the mock provider for local development (FERRYHOPPER_API_KEY unset).
 *
 * Accommodation / Activity: mock providers until CyberHub adapter is built (M2).
 *
 * Each provider is wrapped with its own timeout + retry + circuit breaker.
 */
function providers(): Providers {
  if (cached) return cached;
  const mocks = createMockProviders({ latencyMs: 350 });

  const transport = process.env['FERRYHOPPER_API_KEY']
    ? createFeryhopperProvider()
    : mocks.transport;

  cached = {
    transport: withResilience(transport, { breaker: new CircuitBreaker(), timeoutMs: 10_000 }),
    accommodation: withResilience(mocks.accommodation, { breaker: new CircuitBreaker() }),
    activity: withResilience(mocks.activity, { breaker: new CircuitBreaker() }),
  };
  return cached;
}

/** Normalized search input. Transport uses the structured fields; the others
 *  only use `text` (free-text). */
export interface SearchQuery {
  text?: string;
  origin?: string;
  destination?: string;
  date?: string;
  pax?: Pax;
}

export async function searchInventory(type: ItemType, query: SearchQuery): Promise<Offer[]> {
  const p = providers();
  switch (type) {
    case 'transport': {
      // The dev mock filters offers by `text` against the offer title (which
      // contains port names), so map the destination CODE → name to keep dev
      // search useful. Strip any parenthetical qualifier ("Santorini (Thira)"
      // → "Santorini") so the substring match still hits mock titles. The real
      // Ferryhopper adapter ignores `text` and uses the structured fields, so
      // this is harmless in production.
      const destName = query.destination
        ? portByCode(query.destination)?.name.replace(/\s*\(.*\)\s*/g, '').trim()
        : undefined;
      const text = query.text ?? destName ?? '';
      return p.transport.search({
        origin: query.origin,
        destination: query.destination,
        date: query.date,
        pax: query.pax,
        text,
      });
    }
    case 'accommodation':
      return p.accommodation.search({ text: query.text });
    case 'activity':
      return p.activity.search({ text: query.text });
  }
}
