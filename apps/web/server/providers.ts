import {
  CircuitBreaker,
  createFeryhopperProvider,
  createMockProviders,
  withResilience,
  type ItemType,
  type Offer,
  type Providers,
} from '@b2b/providers';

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

export async function searchInventory(type: ItemType, text: string): Promise<Offer[]> {
  const p = providers();
  switch (type) {
    case 'transport':
      return p.transport.search({ text });
    case 'accommodation':
      return p.accommodation.search({ text });
    case 'activity':
      return p.activity.search({ text });
  }
}
