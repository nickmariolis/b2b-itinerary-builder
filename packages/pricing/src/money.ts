// Money arithmetic. All public amounts are integer minor units.
// Intermediate math runs in a high-precision integer scale (minor units x 1e6)
// using BigInt — there is no IEEE float anywhere in this module (D3).

import type { CurrencyCode, Money, RoundingMode } from './types';

export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PricingError';
  }
}

/** Micro scale: 1 minor unit = 1_000_000 micro units. */
const MICRO = 1_000_000n;

export function money(amount: number, currency: CurrencyCode): Money {
  if (!Number.isInteger(amount)) {
    throw new PricingError(`Money amount must be an integer minor-unit value, got ${amount}`);
  }
  return { amount, currency };
}

export function assertSameCurrency(actual: CurrencyCode, expected: CurrencyCode): void {
  if (actual !== expected) {
    throw new PricingError(`Currency mismatch: ${actual} vs ${expected} (multi-currency is out of scope for M1)`);
  }
}

/** Lift an integer minor-unit amount into micro scale. */
export function toMicro(minor: number): bigint {
  if (!Number.isInteger(minor)) {
    throw new PricingError(`Expected integer minor units, got ${minor}`);
  }
  return BigInt(minor) * MICRO;
}

/** Percent of a base, in micro scale. `bps` is integer basis points (1200 = 12%). */
export function percentMicro(baseMicro: bigint, bps: number): bigint {
  if (!Number.isInteger(bps)) {
    throw new PricingError(`Percent value must be integer basis points, got ${bps}`);
  }
  return (baseMicro * BigInt(bps)) / 10000n;
}

/** Round a micro-scale amount down to integer minor units with the given mode. */
export function roundMicroToMinor(micro: bigint, mode: RoundingMode): number {
  const neg = micro < 0n;
  const abs = neg ? -micro : micro;
  let q = abs / MICRO;
  const r = abs - q * MICRO; // 0 .. MICRO-1
  const twice = r * 2n;

  if (mode === 'HALF_UP') {
    if (twice >= MICRO) q += 1n;
  } else {
    // HALF_EVEN (banker's rounding)
    if (twice > MICRO) {
      q += 1n;
    } else if (twice === MICRO && q % 2n === 1n) {
      q += 1n;
    }
  }

  const signed = neg ? -q : q;
  const n = Number(signed);
  if (!Number.isSafeInteger(n)) {
    throw new PricingError(`Rounded amount ${signed} exceeds the safe integer range`);
  }
  return n;
}
