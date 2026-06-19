import {
  type AccommodationProvider,
  type ActivityProvider,
  type InventoryProvider,
  type Offer,
  type OfferRef,
  ProviderError,
  type Revalidation,
  type TransportProvider,
} from './types';
import { CircuitBreaker, retry, withTimeout } from './resilience';
import { normalizeOffer, type RawOffer } from './validate';

const VALID_UNTIL = '2030-01-01T00:00:00Z';
const EUR = (amount: number) => ({ amount, currency: 'EUR' });

function raw(
  provider: string,
  type: RawOffer['type'],
  token: string,
  title: string,
  subtitle: string,
  net: number,
): RawOffer {
  return { provider, token, type, title, subtitle, net: EUR(net), base: EUR(net), validUntil: VALID_UNTIL };
}

const TRANSPORT: RawOffer[] = [
  raw('mock-transport', 'transport', 't-bluestar', 'Piraeus → Santorini · Blue Star 07:25', 'Ferry · 5h00 · economy', 8600),
  raw('mock-transport', 'transport', 't-seajets', 'Piraeus → Santorini · SeaJets 07:00', 'High-speed · 4h35', 11200),
  raw('mock-transport', 'transport', 't-sjmyk', 'Santorini → Mykonos · SeaJets 10:30', 'High-speed · 2h45', 6900),
];

const ACCOMMODATION: RawOffer[] = [
  raw('mock-accommodation', 'accommodation', 'a-caldera', 'Santorini · Caldera View Suites', 'Junior suite · 3 nights · BB', 42000),
  raw('mock-accommodation', 'accommodation', 'a-oia', 'Santorini · Oia Boutique', 'Sea view · 3 nights · BB', 58000),
  raw('mock-accommodation', 'accommodation', 'a-myk', 'Mykonos · Town Hotel', 'Double · 2 nights · BB', 31000),
];

const ACTIVITY: RawOffer[] = [
  raw('mock-activity', 'activity', 'x-cruise', 'Santorini Caldera Sunset Cruise', 'Semi-private · 5h', 12000),
  raw('mock-activity', 'activity', 'x-wine', 'Santorini Wine Tasting Tour', 'Half-day · guided', 7000),
  raw('mock-activity', 'activity', 'x-delos', 'Mykonos → Delos Day Trip', 'Guided · 6h', 9000),
];

export interface MockOptions {
  latencyMs?: number;
  /** When true, search throws — use to exercise error/circuit-breaker paths. */
  fail?: boolean;
}

class MockProvider implements InventoryProvider<{ text?: string }> {
  constructor(
    public readonly name: string,
    private readonly raws: RawOffer[],
    private readonly opts: MockOptions = {},
  ) {}

  private async lag(): Promise<void> {
    if (this.opts.latencyMs) await new Promise<void>((r) => setTimeout(r, this.opts.latencyMs));
  }

  async search(query: { text?: string }): Promise<Offer[]> {
    await this.lag();
    const text = (query?.text ?? '').trim().toLowerCase();
    if (this.opts.fail || text === 'fail') throw new ProviderError('provider_error', 'mock failure');
    const list = text ? this.raws.filter((o) => o.title.toLowerCase().includes(text)) : this.raws;
    return list.map(normalizeOffer);
  }

  async getOffer(ref: OfferRef): Promise<Offer | null> {
    await this.lag();
    const found = this.raws.find((o) => o.token === ref.token);
    return found ? normalizeOffer(found) : null;
  }

  async revalidate(ref: OfferRef): Promise<Revalidation> {
    const offer = await this.getOffer(ref);
    if (!offer) return { ref, available: false, net: null, validUntil: null, changed: false };
    return { ref, available: true, net: offer.net, validUntil: offer.validUntil, changed: false };
  }
}

export interface Providers {
  transport: TransportProvider;
  accommodation: AccommodationProvider;
  activity: ActivityProvider;
}

export function createMockProviders(opts: MockOptions = {}): Providers {
  return {
    transport: new MockProvider('mock-transport', TRANSPORT, opts) as TransportProvider,
    accommodation: new MockProvider('mock-accommodation', ACCOMMODATION, opts) as AccommodationProvider,
    activity: new MockProvider('mock-activity', ACTIVITY, opts) as ActivityProvider,
  };
}

export interface ResilienceOptions {
  timeoutMs?: number;
  retries?: number;
  breaker?: CircuitBreaker;
}

/** Wrap any provider with per-call timeout + retry (idempotent) + circuit breaker. */
export function withResilience<Q>(provider: InventoryProvider<Q>, opts: ResilienceOptions = {}): InventoryProvider<Q> {
  const timeoutMs = opts.timeoutMs ?? 5000;
  const breaker = opts.breaker ?? new CircuitBreaker();
  const guard = <T>(fn: () => Promise<T>): Promise<T> =>
    breaker.run(() =>
      retry(() => withTimeout(fn(), timeoutMs), {
        retries: opts.retries ?? 2,
        shouldRetry: (e) => !(e instanceof ProviderError && e.code === 'circuit_open'),
      }),
    );

  return {
    name: provider.name,
    search: (q) => guard(() => provider.search(q)),
    getOffer: (ref) => guard(() => provider.getOffer(ref)),
    revalidate: (ref) => guard(() => provider.revalidate(ref)),
  };
}
