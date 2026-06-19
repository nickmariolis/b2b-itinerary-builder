import {
  CircuitBreaker,
  createMockProviders,
  withResilience,
  type ItemType,
  type Offer,
  type Providers,
} from '@b2b/providers';

let cached: Providers | undefined;

// Server-side provider registry. Mock-first (Ferryhopper/CyberHub adapters pending
// API access). Each provider is wrapped with its own timeout + retry + breaker.
function providers(): Providers {
  if (cached) return cached;
  const mocks = createMockProviders({ latencyMs: 350 });
  cached = {
    transport: withResilience(mocks.transport, { breaker: new CircuitBreaker() }),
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
