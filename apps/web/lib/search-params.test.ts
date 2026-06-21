import { describe, it, expect } from 'vitest';
import { parseTransportParams, isCompleteTransportQuery } from './search-params';

const sp = (q: string) => new URLSearchParams(q);

describe('parseTransportParams', () => {
  it('parses origin/destination/date', () => {
    const r = parseTransportParams(sp('origin=PIR&destination=JTR&date=2026-07-01'));
    expect(r.origin).toBe('PIR');
    expect(r.destination).toBe('JTR');
    expect(r.date).toBe('2026-07-01');
  });

  it('defaults to 1 adult when pax params are absent', () => {
    const r = parseTransportParams(sp('origin=PIR'));
    expect(r.pax).toEqual({ adults: 1, children: 0, infants: 0 });
  });

  it('parses adults/children/infants', () => {
    const r = parseTransportParams(sp('adults=2&children=1&infants=1'));
    expect(r.pax.adults).toBe(2);
    expect(r.pax.children).toBe(1);
    expect(r.pax.infants).toBe(1);
  });

  it('parses childAges as a comma list of non-negative ints', () => {
    const r = parseTransportParams(sp('children=2&childAges=8,3'));
    expect(r.pax.childAges).toEqual([8, 3]);
  });

  it('drops malformed childAges entries', () => {
    const r = parseTransportParams(sp('childAges=8,,abc,-1,4'));
    expect(r.pax.childAges).toEqual([8, 4]);
  });

  it('omits childAges when none valid', () => {
    const r = parseTransportParams(sp('childAges=abc'));
    expect(r.pax.childAges).toBeUndefined();
  });

  it('clamps adults to at least 1 and rejects negatives', () => {
    expect(parseTransportParams(sp('adults=0')).pax.adults).toBe(1);
    expect(parseTransportParams(sp('adults=-3')).pax.adults).toBe(1);
    expect(parseTransportParams(sp('children=-2')).pax.children).toBe(0);
  });

  it('treats blank fields as undefined', () => {
    const r = parseTransportParams(sp('origin=&destination=&date='));
    expect(r.origin).toBeUndefined();
    expect(r.destination).toBeUndefined();
    expect(r.date).toBeUndefined();
  });
});

describe('isCompleteTransportQuery', () => {
  it('is true only when origin, destination and date are all set', () => {
    expect(
      isCompleteTransportQuery({ origin: 'PIR', destination: 'JTR', date: '2026-07-01', pax: { adults: 1, children: 0, infants: 0 } }),
    ).toBe(true);
  });
  it('is false when any is missing', () => {
    const pax = { adults: 1, children: 0, infants: 0 };
    expect(isCompleteTransportQuery({ origin: 'PIR', destination: 'JTR', pax })).toBe(false);
    expect(isCompleteTransportQuery({ origin: 'PIR', date: '2026-07-01', pax })).toBe(false);
    expect(isCompleteTransportQuery({ pax })).toBe(false);
  });
});
