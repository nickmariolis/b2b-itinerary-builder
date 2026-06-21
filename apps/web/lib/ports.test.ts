import { describe, it, expect } from 'vitest';
import { PORTS, searchPorts, portByCode } from './ports';

describe('searchPorts', () => {
  it('returns the first `limit` ports for an empty query', () => {
    expect(searchPorts('', 5)).toHaveLength(5);
    expect(searchPorts('   ', 3)).toHaveLength(3);
  });

  it('matches by name, case-insensitively', () => {
    const r = searchPorts('santor');
    expect(r[0]?.code).toBe('JTR');
    expect(searchPorts('SANTOR')[0]?.code).toBe('JTR');
  });

  it('matches by code', () => {
    const r = searchPorts('pir');
    expect(r.some((p) => p.code === 'PIR')).toBe(true);
  });

  it('ranks name-prefix matches ahead of incidental substring matches', () => {
    // "par" prefixes Paros; should come before any mid-string hit.
    expect(searchPorts('par')[0]?.name).toBe('Paros');
  });

  it('respects the limit', () => {
    expect(searchPorts('a', 4).length).toBeLessThanOrEqual(4);
  });

  it('returns nothing for a non-matching query', () => {
    expect(searchPorts('zzzznotaport')).toEqual([]);
  });
});

describe('portByCode', () => {
  it('resolves a known code (case-insensitive)', () => {
    expect(portByCode('jtr')?.name).toBe('Santorini (Thira)');
  });
  it('returns undefined for an unknown code', () => {
    expect(portByCode('XXX')).toBeUndefined();
  });
});

describe('PORTS data integrity', () => {
  it('has unique codes', () => {
    const codes = PORTS.map((p) => p.code);
    expect(new Set(codes).size).toBe(codes.length);
  });
  it('every entry has a non-empty code, name and country', () => {
    for (const p of PORTS) {
      expect(p.code).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.country).toMatch(/^[A-Z]{2}$/);
    }
  });
});
