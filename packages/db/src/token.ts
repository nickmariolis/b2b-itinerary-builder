import { createHash, randomBytes } from 'node:crypto';

/**
 * Generate a public proposal token: 256 bits of CSPRNG entropy, URL-safe.
 * The raw token goes in the URL; only its hash is persisted (PLAN.md #4).
 */
export function generateToken(): string {
  return randomBytes(32).toString('base64url');
}

/** SHA-256 hex of a token. Deterministic; store this, never the raw token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
