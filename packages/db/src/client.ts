import pg from 'pg';
import { runMigrations } from './migrate';
import type { Db, Executor, LoginUser, QueryResult } from './types';

/** Structural shape of a PGlite instance — kept structural so PGlite stays a
 *  test-only (dev) dependency and never ships in the production bundle. */
export interface PgliteLike {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: R[] }>;
  exec(sql: string): Promise<unknown>;
  close(): Promise<void>;
}

interface Conn {
  query<R = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<QueryResult<R>>;
  exec(sql: string): Promise<void>;
  release(): Promise<void>;
}

async function txTenant<T>(conn: Conn, tenantId: string, fn: (x: Executor) => Promise<T>): Promise<T> {
  await conn.exec('BEGIN');
  try {
    await conn.exec('SET LOCAL ROLE app_authenticated');
    await conn.query("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
    const result = await fn({ query: conn.query });
    await conn.exec('COMMIT');
    return result;
  } catch (err) {
    await conn.exec('ROLLBACK');
    throw err;
  }
}

async function txAdmin<T>(conn: Conn, fn: (x: Executor) => Promise<T>): Promise<T> {
  await conn.exec('BEGIN');
  try {
    const result = await fn({ query: conn.query });
    await conn.exec('COMMIT');
    return result;
  } catch (err) {
    await conn.exec('ROLLBACK');
    throw err;
  }
}

async function readPublicProposal(conn: Conn, tokenHash: string): Promise<unknown | null> {
  await conn.exec('BEGIN');
  try {
    await conn.exec('SET LOCAL ROLE app_authenticated');
    const { rows } = await conn.query<{ payload: unknown }>(
      'SELECT get_public_proposal($1) AS payload',
      [tokenHash],
    );
    await conn.exec('COMMIT');
    return rows[0]?.payload ?? null;
  } catch (err) {
    await conn.exec('ROLLBACK');
    throw err;
  }
}

interface AuthUserRow {
  id: string;
  tenant_id: string;
  role: 'admin' | 'agent';
  email: string;
  password_hash: string | null;
}

async function readAuthUser(conn: Conn, email: string): Promise<LoginUser | null> {
  await conn.exec('BEGIN');
  try {
    await conn.exec('SET LOCAL ROLE app_authenticated');
    const { rows } = await conn.query<AuthUserRow>('SELECT * FROM auth_find_user($1)', [email]);
    await conn.exec('COMMIT');
    const r = rows[0];
    if (!r) return null;
    return { id: r.id, tenantId: r.tenant_id, role: r.role, email: r.email, passwordHash: r.password_hash };
  } catch (err) {
    await conn.exec('ROLLBACK');
    throw err;
  }
}

abstract class BaseDb implements Db {
  protected abstract acquire(): Promise<Conn>;
  abstract close(): Promise<void>;

  async migrate(): Promise<void> {
    const conn = await this.acquire();
    try {
      await runMigrations(conn);
    } finally {
      await conn.release();
    }
  }

  async withTenant<T>(tenantId: string, fn: (x: Executor) => Promise<T>): Promise<T> {
    const conn = await this.acquire();
    try {
      return await txTenant(conn, tenantId, fn);
    } finally {
      await conn.release();
    }
  }

  async withAdmin<T>(fn: (x: Executor) => Promise<T>): Promise<T> {
    const conn = await this.acquire();
    try {
      return await txAdmin(conn, fn);
    } finally {
      await conn.release();
    }
  }

  async getPublicProposal(tokenHash: string): Promise<unknown | null> {
    const conn = await this.acquire();
    try {
      return await readPublicProposal(conn, tokenHash);
    } finally {
      await conn.release();
    }
  }

  async findUserForLogin(email: string): Promise<LoginUser | null> {
    const conn = await this.acquire();
    try {
      return await readAuthUser(conn, email);
    } finally {
      await conn.release();
    }
  }
}

class PgDb extends BaseDb {
  private pool: pg.Pool;
  constructor(connectionString: string) {
    super();
    this.pool = new pg.Pool({ connectionString });
  }
  protected async acquire(): Promise<Conn> {
    const client = await this.pool.connect();
    return {
      query: (sql, params) => client.query(sql, params) as Promise<QueryResult<never>>,
      exec: async (sql) => {
        await client.query(sql);
      },
      release: async () => {
        client.release();
      },
    };
  }
  async close(): Promise<void> {
    await this.pool.end();
  }
}

class PgliteDb extends BaseDb {
  constructor(private readonly db: PgliteLike) {
    super();
  }
  protected async acquire(): Promise<Conn> {
    return {
      query: (sql, params) => this.db.query(sql, params) as Promise<QueryResult<never>>,
      exec: async (sql) => {
        await this.db.exec(sql);
      },
      release: async () => {},
    };
  }
  async close(): Promise<void> {
    await this.db.close();
  }
}

/** Production: a node-postgres pool. The connection role must be a non-superuser
 *  member of app_authenticated so RLS is enforced. */
export function createPgDb(connectionString: string): Db {
  return new PgDb(connectionString);
}

/** Tests / local: wrap a PGlite instance (in-process Postgres). */
export function createPgliteDb(pglite: PgliteLike): Db {
  return new PgliteDb(pglite);
}
