import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { checkDatabaseHealth } from './db/pool.js';
import { authRouter } from './routes/auth.routes.js';
import { briefingsRouter } from './routes/briefings.routes.js';
import { chatRouter } from './routes/chat.routes.js';
import { filesRouter } from './routes/files.routes.js';
import { knowledgeRouter } from './routes/knowledge.routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createApp() {
  const app = express();

  // Hide Express fingerprint header
  app.disable('x-powered-by');

  // 1. Correlation Request ID middleware for audit logging & tracing
  app.use((req: Request, res: Response, next: NextFunction) => {
    const requestId = crypto.randomUUID();
    res.setHeader('X-Request-Id', requestId);
    next();
  });

  // 2. Helmet security headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options)
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );

  // 3. Strict CORS allowlist (never use wildcard '*' with credentials)
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow server-to-server / curl requests in dev when origin header is absent
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.CORS_ALLOWED_ORIGINS.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    })
  );

  // 4. Global baseline rate limiter (120 requests / minute per IP)
  // Stricter endpoint-specific limiters will be attached to /api/auth and /api/chat in Milestones 3 & 5.
  const globalLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: {
      error: 'TooManyRequests',
      message: 'Rate limit exceeded. Please wait before sending more requests.',
    },
  });
  app.use(globalLimiter);

  // 5. Strict JSON, URL-encoded body size limits & Cookie Parser
  app.use(cookieParser());
  app.use(express.json({ limit: '256kb', strict: true }));
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  // 6. Health & Readiness Check Endpoint
  app.get('/health', async (_req: Request, res: Response) => {
    try {
      const dbHealth = await checkDatabaseHealth();
      const isHealthy = dbHealth.connected && dbHealth.pgvectorInstalled;

      res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'ok' : 'degraded',
        service: 'ai-business-kms-server',
        edition: env.EDITION,
        timestamp: new Date().toISOString(),
        database: dbHealth,
      });
    } catch (error) {
      console.error('❌ [HealthCheck] Database probe failed:', error);
      res.status(503).json({
        status: 'unhealthy',
        service: 'ai-business-kms-server',
        edition: env.EDITION,
        timestamp: new Date().toISOString(),
        database: {
          connected: false,
          error: 'Database connection check failed',
        },
      });
    }
  });

  // 7. API Route Mounts
  app.use('/api/auth', authRouter);
  app.use('/api/knowledge', knowledgeRouter);
  app.use('/api/files', filesRouter);
  app.use('/api/chat', chatRouter);
  app.use('/api/briefings', briefingsRouter);

  // 8. Production Single-Server Frontend Hosting (Serves compiled Vite React SPA from client/dist)
  const clientDistPath = path.resolve(__dirname, '../../client/dist');
  const clientIndexHtml = path.join(clientDistPath, 'index.html');

  if (fs.existsSync(clientIndexHtml)) {
    app.use(
      express.static(clientDistPath, {
        maxAge: '1d',
        index: false,
      })
    );

    // SPA Catch-All for non-API GET requests so client-side routing works seamlessly
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api') || req.path === '/health') {
        next();
        return;
      }
      res.sendFile(clientIndexHtml);
    });
  }

  // 9. 404 Catch-All Handler
  app.use((req: Request, res: Response) => {
    res.status(404).json({
      error: 'NotFound',
      message: `Route ${req.method} ${req.originalUrl} does not exist`,
    });
  });

  // 8. Centralized Error Handler (Never leak stack traces or internal DB details to clients)
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    if (err.message === 'Origin not allowed by CORS policy') {
      res.status(403).json({
        error: 'ForbiddenOrigin',
        message: 'CORS policy blocks requests from this origin.',
      });
      return;
    }

    console.error('🔥 [UnhandledError]:', err);
    res.status(500).json({
      error: 'InternalServerError',
      message:
        env.NODE_ENV === 'development'
          ? err.message
          : 'An unexpected error occurred.',
    });
  });

  return app;
}
