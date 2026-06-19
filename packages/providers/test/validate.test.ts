import { describe, it, expect } from 'vitest';
import { normalizeOffer, ProviderError } from '../src/index';

const good = {
  provider: 'ferryhopper',
  token: 'abc',
  type: 'transport',
  title: 'Piraeus → Santorini',
  net: { amount: 8600, currency: 'EUR' },
  base: { amount: 8600, currency: 'EUR' },
  validUntil: '2030-01-01T00:00:00Z',
};

describe('normalizeOffer', () => {
  it('normalizes a valid raw offer to an opaque-ref Offer', () => {
    const offer = normalizeOffer(good);
    expect(offer.ref).toEqual({ provider: 'ferryhopper', token: 'abc' });
    expect(offer.net).toEqual({ amount: 8600, currency: 'EUR' });
    expect(offer.price.base).toEqual({ amount: 8600, currency: 'EUR' });
  });

  it('fails closed on a malformed response', () => {
    expect(() => normalizeOffer({ ...good, net: { amount: 86.5, currency: 'EUR' } })).toThrow(ProviderError);
    expect(() => normalizeOffer({ ...good, title: '' })).toThrow(ProviderError);
    expect(() => normalizeOffer(null)).toThrow(ProviderError);
  });

  it('tags the error code invalid_response', () => {
    try {
      normalizeOffer({});
      throw new Error('should have thrown');
    } catch (e) {
      expect((e as ProviderError).code).toBe('invalid_response');
    }
  });
});
