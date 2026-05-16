/**
 * Set a user's password in PostgreSQL (reset existing, or create user with --create).
 *
 * Usage:
 *   npm run reset-password -- you@email.com "YourNewPass8+"
 *   npm run reset-password -- you@email.com "YourNewPass8+" --create
 *
 * Without --create: only updates if the user row already exists.
 * With --create: inserts the user if missing (same defaults as /api/auth/register: is_admin true),
 *   or updates password if they already exist.
 *
 * Requires DATABASE_URL (or PG*) in .env at repo root.
 */

import { config } from 'dotenv';
import bcrypt from 'bcrypt';
import pg from 'pg';

config();

const SALT_ROUNDS = 12;

async function main() {
  const raw = process.argv.slice(2).filter((a) => a !== '--');
  const create = raw.includes('--create');
  const pos = raw.filter((a) => a !== '--create');
  const [email, newPassword] = pos;

  if (!email || !newPassword) {
    console.error('Usage: npm run reset-password -- <email> "<new-password>" [--create]');
    console.error('  (no --create)  Update password only if user already exists.');
    console.error('  --create        Create user if missing, else update password.');
    process.exit(1);
  }
  if (newPassword.length < 8) {
    console.error('Password must be at least 8 characters.');
    process.exit(1);
  }

  const pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    host: process.env.PGHOST,
    port: process.env.PGPORT ? parseInt(process.env.PGPORT, 10) : undefined,
    user: process.env.PGUSER,
    password: process.env.PGPASSWORD,
    database: process.env.PGDATABASE,
  });

  const normalized = email.trim().toLowerCase();
  const hash = await bcrypt.hash(newPassword, SALT_ROUNDS);

  if (create) {
    const r = await pool.query(
      `INSERT INTO users (email, password_hash, is_admin)
       VALUES ($1, $2, true)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, updated_at = NOW()
       RETURNING id, email, (xmax = 0) AS was_insert`,
      [normalized, hash]
    );
    const row = r.rows[0] as { id: number; email: string; was_insert: boolean };
    console.log(
      row.was_insert
        ? `Created user: ${row.email} (id ${row.id})`
        : `Password updated for: ${row.email} (id ${row.id})`
    );
    await pool.end();
    return;
  }

  const r = await pool.query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE email = $2 RETURNING id, email',
    [hash, normalized]
  );

  if (r.rowCount === 0) {
    console.error(`No user found with email: ${normalized}`);
    console.error('Options:');
    console.error('  • Register in the app (email must be in ALLOWED_EMAILS in .env), or');
    console.error(`  • Run: npm run reset-password -- ${normalized} "<password>" --create`);
    await pool.end();
    process.exit(1);
  }

  console.log(`Password updated for: ${r.rows[0].email} (id ${r.rows[0].id})`);
  await pool.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
