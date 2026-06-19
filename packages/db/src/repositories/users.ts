import type { AppUserRole, Executor, NewUser } from '../types';

/** Provision a user. Run via withAdmin (privileged) — not an app-role op. */
export async function createUser(x: Executor, input: NewUser): Promise<string> {
  const { rows } = await x.query<{ id: string }>(
    'INSERT INTO app_user (tenant_id, email, role, password_hash) VALUES ($1, $2, $3, $4) RETURNING id',
    [input.tenantId, input.email, input.role satisfies AppUserRole, input.passwordHash],
  );
  return rows[0]!.id;
}
