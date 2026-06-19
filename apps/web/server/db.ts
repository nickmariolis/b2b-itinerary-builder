import { createPgDb, type Db } from '@b2b/db';

let cached: Db | null | undefined;

// Lazily create the DB client from DATABASE_URL. Returns null when unset so the
// app still runs (proposal routes fall back to a sample) without a database.
export function getDb(): Db | null {
  if (cached !== undefined) return cached;
  const url = process.env.DATABASE_URL;
  cached = url ? createPgDb(url) : null;
  return cached;
}
