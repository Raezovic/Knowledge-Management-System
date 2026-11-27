import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { db } from './index.js';
import { closeDatabasePool, pool } from './pool.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function runMigrations() {
  console.log('⏳ [Migrate] Ensuring pgvector extension and running SQL migrations...');
  const client = await pool.connect();

  try {
    // Guarantee pgvector is active before creating vector(768) columns or HNSW indexes
    await client.query('CREATE EXTENSION IF NOT EXISTS vector;');
    await client.query('CREATE EXTENSION IF NOT EXISTS pgcrypto;');
  } finally {
    client.release();
  }

  const migrationsFolder = path.resolve(__dirname, '../../drizzle');
  await migrate(db, { migrationsFolder });

  console.log('✅ [Migrate] All Drizzle SQL migrations applied successfully.');
  await closeDatabasePool();
}

runMigrations().catch(async (err) => {
  console.error('❌ [Migrate] Migration failed:', err);
  await closeDatabasePool();
  process.exit(1);
});
