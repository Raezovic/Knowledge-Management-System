import { drizzle } from 'drizzle-orm/node-postgres';
import { pool } from './pool.js';
import * as schema from './schema.js';

/**
 * Shared Drizzle ORM instance backed by our hardened `pg.Pool`.
 * Every query executed through `db` automatically uses parameterized SQL
 * bindings ($1, $2, ...) to prevent SQL Injection (OWASP ASVS V5.3.4).
 */
export const db = drizzle(pool, { schema });

export { schema };
