import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { searchInventory } from './providers';

// These run against the dev mock (FERRYHOPPER_API_KEY unset).
describe('searchInventory (mock provider)', () => {
  const prevKey = process.env['FERRYHOPPER_API_KEY'];
  beforeEach(() => {
    delete process.env['FERRYHOPPER_API_KEY'];
  });
  afterEach(() => {
    if (prevKey !== undefined) process.env['FERRYHOPPER_API_KEY'] = prevKey;
  });

  it('filters transport by destination port name (code → name)', async () => {
    // JTR → "Santorini (Thira)" → "Santorini" → matches mock Santorini sailings.
    const offers = await searchInventory('transport', {
      origin: 'PIR',
      destination: 'JTR',
      date: '2026-07-01',
      pax: { adults: 2, children: 0, infants: 0 },
    });
    expect(offers.length).toBeGreaterThanOrEqual(2);
    expect(offers.every((o) => o.title.toLowerCase().includes('santorini'))).toBe(true);
  });

  it('returns all transport offers when no destination filter resolves', async () => {
    const offers = await searchInventory('transport', {
      origin: 'PIR',
      destination: 'UNKNOWNCODE',
      date: '2026-07-01',
      pax: { adults: 1, children: 0, infants: 0 },
    });
    // Unknown code → no text filter → mock returns its full list.
    expect(offers.length).toBeGreaterThanOrEqual(3);
  });

  it('free-text accommodation search still works', async () => {
    const offers = await searchInventory('accommodation', { text: 'mykonos' });
    expect(offers.length).toBeGreaterThanOrEqual(1);
    expect(offers.every((o) => o.title.toLowerCase().includes('mykonos'))).toBe(true);
  });
});
