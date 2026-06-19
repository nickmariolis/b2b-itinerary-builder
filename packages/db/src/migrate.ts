import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** A connection that can run multi-statement SQL (exec) and parameterized queries. */
export interface MigrationConn {
  exec(sql: string): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }>;
}

// Resolved from this module's own location (dist/ or src/) → ../migrations.
// Built with path.join (not `new URL('../migrations', import.meta.url)`) so
// bundlers don't try to resolve the directory as a module dependency.
const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

/** Apply pending .sql migrations in lexical order, tracked in schema_migrations. */
export async function runMigrations(conn: MigrationConn): Promise<void> {
  await conn.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (id text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
  );

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  for (const file of files) {
    const { rows } = await conn.query('SELECT 1 FROM schema_migrations WHERE id = $1', [file]);
    if (rows.length > 0) continue;

    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8');
    await conn.exec('BEGIN');
    try {
      await conn.exec(sql);
      await conn.query('INSERT INTO schema_migrations (id) VALUES ($1)', [file]);
      await conn.exec('COMMIT');
    } catch (err) {
      await conn.exec('ROLLBACK');
      throw err;
    }
  }
}
