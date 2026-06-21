import { describe, it, expect } from 'vitest';
import { addDays, slotDate, tomorrowIso } from './dates';

describe('addDays', () => {
  it('adds days within a month', () => {
    expect(addDays('2026-07-01', 3)).toBe('2026-07-04');
  });
  it('rolls over month boundaries', () => {
    expect(addDays('2026-07-30', 3)).toBe('2026-08-02');
  });
  it('handles zero', () => {
    expect(addDays('2026-07-01', 0)).toBe('2026-07-01');
  });
  it('rolls over a leap day', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
  });
});

describe('slotDate', () => {
  it('is start + dayIndex', () => {
    expect(slotDate('2026-07-01', 0)).toBe('2026-07-01');
    expect(slotDate('2026-07-01', 2)).toBe('2026-07-03');
  });
});

describe('tomorrowIso', () => {
  it('returns the following calendar day', () => {
    expect(tomorrowIso(new Date('2026-06-21T15:00:00Z'))).toBe('2026-06-22');
  });
  it('rolls over year end', () => {
    expect(tomorrowIso(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01-01');
  });
});
