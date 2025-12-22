/**
 * PostgreSQL Database Connection Pool
 */

import pg from 'pg';
import { config } from 'dotenv';

config();

const { Pool } = pg;

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Falls back to PGHOST, PGPORT, PGUSER, PGPASSWORD, PGDATABASE env vars
});

// Test connection on startup
pool
  .query('SELECT NOW()')
  .then(() => console.log('Database connected'))
  .catch((err) => console.error('Database connection error:', err.message));

export default pool;
