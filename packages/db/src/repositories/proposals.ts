import type { CreatedProposal, Executor, NewProposal } from '../types';
import { generateToken, hashToken } from '../token';

/** Create a proposal with a fresh hashed token and mandatory expiry (#4). */
export async function createProposal(x: Executor, input: NewProposal): Promise<CreatedProposal> {
  const token = generateToken();
  const tokenHash = hashToken(token);
  const ttlDays = input.ttlDays ?? 30;

  const { rows } = await x.query<{ id: string; expires_at: string }>(
    `INSERT INTO proposal (tenant_id, itinerary_id, public_token_hash, expires_at, payload)
     VALUES ($1, $2, $3, now() + ($4 || ' days')::interval, $5::jsonb)
     RETURNING id, expires_at`,
    [input.tenantId, input.itineraryId, tokenHash, String(ttlDays), JSON.stringify(input.payload)],
  );

  return { id: rows[0]!.id, token, expiresAt: rows[0]!.expires_at };
}

/** Revoke a proposal so its public link stops resolving. */
export async function revokeProposal(x: Executor, id: string): Promise<void> {
  await x.query('UPDATE proposal SET revoked = true WHERE id = $1', [id]);
}
