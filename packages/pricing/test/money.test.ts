import { describe, it, expect } from 'vitest';
import {
  money,
  assertSameCurrency,
  toMicro,
  percentMicro,
  roundMicroToMinor,
  PricingError,
} from '../src/money';

const minorToMicro = (whole: number, micro = 0): bigint => BigInt(whole) * 1_000_000n + BigInt(micro);

describe('money()', () => {
  it('accepts integer minor units', () => {
    expect(money(1234, 'EUR')).toEqual({ amount: 1234, currency: 'EUR' });
  });
  it('rejects non-integer amounts', () => {
    expect(() => money(12.5, 'EUR')).toThrow(PricingError);
  });
});

describe('assertSameCurrency()', () => {
  it('passes on match', () => {
    expect(() => assertSameCurrency('EUR', 'EUR')).not.toThrow();
  });
  it('throws on mismatch', () => {
    expect(() => assertSameCurrency('USD', 'EUR')).toThrow(PricingError);
  });
});

describe('percentMicro()', () => {
  it('computes basis points of a micro base', () => {
    // 12% of 1000 minor units = 120 minor units
    expect(percentMicro(toMicro(1000), 1200)).toBe(toMicro(120));
  });
  it('rejects non-integer basis points', () => {
    expect(() => percentMicro(toMicro(1000), 12.5)).toThrow(PricingError);
  });
});

describe('roundMicroToMinor() HALF_UP', () => {
  it('rounds .4 down', () => {
    expect(roundMicroToMinor(minorToMicro(12, 400_000), 'HALF_UP')).toBe(12);
  });
  it('rounds .5 up (away from zero)', () => {
    expect(roundMicroToMinor(minorToMicro(12, 500_000), 'HALF_UP')).toBe(13);
  });
  it('rounds .6 up', () => {
    expect(roundMicroToMinor(minorToMicro(12, 600_000), 'HALF_UP')).toBe(13);
  });
  it('handles negative .5 away from zero', () => {
    expect(roundMicroToMinor(-minorToMicro(12, 500_000), 'HALF_UP')).toBe(-13);
  });
});

describe('toMicro()', () => {
  it('rejects non-integer minor units', () => {
    expect(() => toMicro(10.5)).toThrow(PricingError);
  });
});

describe('roundMicroToMinor() guards', () => {
  it('throws when the rounded amount exceeds the safe integer range', () => {
    const huge = BigInt('9007199254740993') * 1_000_000n; // > Number.MAX_SAFE_INTEGER
    expect(() => roundMicroToMinor(huge, 'HALF_UP')).toThrow(PricingError);
  });
});

describe('roundMicroToMinor() HALF_EVEN', () => {
  it('rounds .5 to even (down to 12)', () => {
    expect(roundMicroToMinor(minorToMicro(12, 500_000), 'HALF_EVEN')).toBe(12);
  });
  it('rounds .5 to even (up to 14)', () => {
    expect(roundMicroToMinor(minorToMicro(13, 500_000), 'HALF_EVEN')).toBe(14);
  });
  it('rounds .6 up regardless of parity', () => {
    expect(roundMicroToMinor(minorToMicro(12, 600_000), 'HALF_EVEN')).toBe(13);
  });
});
