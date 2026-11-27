import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

/**
 * Why Connection Pooling Matters:
 * Opening a raw TCP + TLS + PostgreSQL authentication handshake on every HTTP
 * request takes 15-40ms and quickly exhausts PostgreSQL's `max_connections` limit
 * under concurrent traffic (like parallel RAG queries + metric aggregations).
 *
 * `pg.Pool` maintains a warm pool of reusable database connections. We also set
 * `statement_timeout` per connection so a runaway query cannot lock up a worker
 * indefinitely (Denial-of-Service protection).
 */
export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: env.DB_IDLE_TIMEOUT_MS,
  connectionTimeoutMillis: env.DB_CONNECTION_TIMEOUT_MS,
  statement_timeout: 15_000, // Abort any single SQL statement taking longer than 15s
  application_name: `kms_server_${env.EDITION}`,
});

// Prevent unhandled pool background errors from crashing the Node process silently
pool.on('error', (err) => {
  console.error('⚠️ [DB Pool] Unexpected error on idle PostgreSQL client:', err.message);
});

export interface DatabaseHealthStatus {
  connected: boolean;
  pgVersion: string | null;
  pgvectorInstalled: boolean;
  pgvectorVersion: string | null;
  latencyMs: number;
  poolStats: {
    totalCount: number;
    idleCount: number;
    waitingCount: number;
  };
}

/**
 * Verifies database connectivity and confirms the `vector` extension (`pgvector`)
 * is active in the current database.
 */
export async function checkDatabaseHealth(): Promise<DatabaseHealthStatus> {
  const start = performance.now();
  const client = await pool.connect();

  try {
    const versionResult = await client.query<{ server_version: string }>(
      'SHOW server_version;'
    );
    const extResult = await client.query<{ extversion: string }>(
      "SELECT extversion FROM pg_extension WHERE extname = 'vector';"
    );

    const latencyMs = Math.round((performance.now() - start) * 100) / 100;
    const pgVersion = versionResult.rows[0]?.server_version ?? null;
    const pgvectorVersion = extResult.rows[0]?.extversion ?? null;

    return {
      connected: true,
      pgVersion,
      pgvectorInstalled: Boolean(pgvectorVersion),
      pgvectorVersion,
      latencyMs,
      poolStats: {
        totalCount: pool.totalCount,
        idleCount: pool.idleCount,
        waitingCount: pool.waitingCount,
      },
    };
  } finally {
    // CRITICAL: Always release the client back to the pool in a `finally` block
    // to prevent connection leaks when queries throw errors.
    client.release();
  }
}

export async function closeDatabasePool(): Promise<void> {
  await pool.end();
}
