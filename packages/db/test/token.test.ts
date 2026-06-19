import { describe, it, expect } from 'vitest';
import { generateToken, hashToken } from '../src/index';

describe('token', () => {
  it('generates URL-safe high-entropy tokens', () => {
    const t = generateToken();
    expect(t).toMatch(/^[A-Za-z0-9_-]+$/); // base64url
    expect(t.length).toBeGreaterThanOrEqual(43); // 256 bits
  });

  it('generates distinct tokens', () => {
    const set = new Set(Array.from({ length: 200 }, () => generateToken()));
    expect(set.size).toBe(200);
  });

  it('hashes deterministically to 64 hex chars and differs per token', () => {
    const t = generateToken();
    expect(hashToken(t)).toBe(hashToken(t));
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashToken(t)).not.toBe(hashToken(generateToken()));
  });
});
