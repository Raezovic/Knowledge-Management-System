import { closeDatabasePool, pool } from './pool.js';

async function verifySchema() {
  const client = await pool.connect();

  try {
    const tablesResult = await client.query<{ table_name: string }>(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    const tenantColumnsResult = await client.query<{
      table_name: string;
      column_name: string;
      is_nullable: string;
    }>(`
      SELECT table_name, column_name, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND column_name = 'organization_id'
      ORDER BY table_name;
    `);

    const vectorIndexResult = await client.query<{
      indexname: string;
      indexdef: string;
    }>(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname = 'document_chunks_embedding_hnsw_idx';
    `);

    console.log('\n📊 [Schema Verification Report]');
    console.log('1. Public Tables Created:');
    for (const row of tablesResult.rows) {
      console.log(`   - ${row.table_name}`);
    }

    console.log('\n2. Multi-Tenant Isolation Columns (organization_id NOT NULL):');
    for (const row of tenantColumnsResult.rows) {
      console.log(
        `   - ${row.table_name}.${row.column_name} (nullable: ${row.is_nullable})`
      );
    }

    console.log('\n3. pgvector HNSW Cosine Index:');
    if (vectorIndexResult.rows[0]) {
      console.log(`   ✅ ${vectorIndexResult.rows[0].indexname}`);
      console.log(`      ${vectorIndexResult.rows[0].indexdef}`);
    } else {
      console.error('   ❌ HNSW vector index not found!');
      process.exitCode = 1;
    }
  } finally {
    client.release();
    await closeDatabasePool();
  }
}

void verifySchema();
