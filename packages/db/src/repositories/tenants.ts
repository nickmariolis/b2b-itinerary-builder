import type { Executor } from '../types';

/** Provision a tenant. Run via withAdmin (privileged) — not an app-role op. */
export async function createTenant(x: Executor, name: string, currency = 'EUR'): Promise<string> {
  const { rows } = await x.query<{ id: string }>(
    'INSERT INTO tenant (name, default_currency) VALUES ($1, $2) RETURNING id',
    [name, currency],
  );
  return rows[0]!.id;
}
