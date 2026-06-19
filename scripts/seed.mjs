// Seed a demo tenant + login user. Requires DATABASE_URL (a privileged connection)
// and @b2b/db built (npm run build -w @b2b/db).
//
//   DATABASE_URL=postgres://... node scripts/seed.mjs
//   SEED_EMAIL=me@dmc.eu SEED_PASSWORD=secret DATABASE_URL=... node scripts/seed.mjs
//
// The password hash format matches apps/web server/auth/password.ts (scrypt).

import { randomBytes, scryptSync } from 'node:crypto';
import { createPgDb, createTenant, createUser } from '@b2b/db';

function hashPassword(pw) {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('base64url')}$${scryptSync(pw, salt, 64).toString('base64url')}`;
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('Set DATABASE_URL first.');
  process.exit(1);
}

const email = process.env.SEED_EMAIL ?? 'agent@demo.eu';
const password = process.env.SEED_PASSWORD ?? 'password123';

const db = createPgDb(url);
await db.migrate();
const tenantId = await db.withAdmin((x) => createTenant(x, 'Demo DMC'));
await db.withAdmin((x) =>
  createUser(x, { tenantId, email, role: 'agent', passwordHash: hashPassword(password) }),
);
await db.close();

console.log(`Seeded tenant ${tenantId}`);
console.log(`Login: ${email} / ${password}`);
