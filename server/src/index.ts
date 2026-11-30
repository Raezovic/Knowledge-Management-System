import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseHealth, closeDatabasePool } from './db/pool.js';
import { startMorningBriefingCronScheduler } from './services/briefing.service.js';

async function bootstrap() {
  const app = createApp();

  // Verify database pool and pgvector extension at startup
  try {
    const health = await checkDatabaseHealth();
    console.log(
      `✅ [DB] Connected to PostgreSQL ${health.pgVersion} (${health.latencyMs}ms) | pgvector: ${
        health.pgvectorInstalled ? `v${health.pgvectorVersion}` : 'MISSING'
      }`
    );
  } catch (err) {
    console.warn(
      '⚠️ [DB] PostgreSQL is not reachable yet. Server will still start, and /health will report 503 until DB is up.',
      err instanceof Error ? err.message : err
    );
  }

  const server = app.listen(env.PORT, () => {
    console.log(
      `🚀 [Server] AI Business KMS (${env.EDITION.toUpperCase()} Edition) running on http://localhost:${env.PORT}`
    );
    console.log(`🩺 [Health] Probe available at http://localhost:${env.PORT}/health`);
    if (env.ENABLE_BRIEFING_CRON) {
      startMorningBriefingCronScheduler();
      console.log('⏰ [Cron] Automated daily 07:00 AM briefing scheduler enabled.');
    }
  });

  // Graceful shutdown: stop accepting new HTTP requests and drain SQL pool connections cleanly
  const shutdown = async (signal: string) => {
    console.log(`\n🛑 [${signal}] Shutting down server and draining PostgreSQL pool...`);
    server.close(async () => {
      await closeDatabasePool();
      console.log('✅ [Shutdown] Clean exit complete.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

void bootstrap();
