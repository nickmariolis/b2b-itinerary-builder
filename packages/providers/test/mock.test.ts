import { describe, it, expect } from 'vitest';
import { createMockProviders, withResilience, CircuitBreaker, ProviderError } from '../src/index';

describe('mock providers', () => {
  it('search returns normalized offers and filters by text', async () => {
    const { transport } = createMockProviders();
    const all = await transport.search({});
    expect(all.length).toBe(3);
    expect(all[0]!.ref.token).toBeTruthy();

    const filtered = await transport.search({ text: 'mykonos' });
    expect(filtered.every((o) => o.title.toLowerCase().includes('mykonos'))).toBe(true);
  });

  it('getOffer + revalidate resolve a known ref', async () => {
    const { accommodation } = createMockProviders();
    const [offer] = await accommodation.search({});
    const got = await accommodation.getOffer(offer!.ref);
    expect(got?.title).toBe(offer!.title);
    const reval = await accommodation.revalidate(offer!.ref);
    expect(reval).toMatchObject({ available: true, changed: false });
  });

  it('revalidate reports unavailable for an unknown ref', async () => {
    const { activity } = createMockProviders();
    const reval = await activity.revalidate({ provider: 'mock-activity', token: 'nope' });
    expect(reval.available).toBe(false);
  });
});

describe('withResilience', () => {
  it('retries a flaky provider and still succeeds', async () => {
    let calls = 0;
    const flaky = {
      name: 'flaky',
      search: async () => {
        calls += 1;
        if (calls < 2) throw new ProviderError('provider_error');
        return [];
      },
      getOffer: async () => null,
      revalidate: async () => ({ ref: { provider: 'flaky', token: 'x' }, available: false, net: null, validUntil: null, changed: false }),
    };
    const resilient = withResilience(flaky, { retries: 2 });
    await expect(resilient.search({})).resolves.toEqual([]);
    expect(calls).toBe(2);
  });

  it('trips the breaker after repeated failures', async () => {
    const breaker = new CircuitBreaker({ threshold: 1, resetMs: 10_000, now: () => 1000 });
    const down = {
      name: 'down',
      search: async () => {
        throw new ProviderError('provider_error');
      },
      getOffer: async () => null,
      revalidate: async () => ({ ref: { provider: 'down', token: 'x' }, available: false, net: null, validUntil: null, changed: false }),
    };
    const resilient = withResilience(down, { retries: 0, breaker });
    await expect(resilient.search({})).rejects.toMatchObject({ code: 'provider_error' });
    // breaker now open → fast reject
    await expect(resilient.search({})).rejects.toMatchObject({ code: 'circuit_open' });
  });
});
