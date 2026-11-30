import { and, desc, eq, sql } from 'drizzle-orm';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../db/index.js';
import { businessMetrics, documents } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import { ingestInfoDump } from '../services/ingestion.service.js';
import { invalidateOrganizationRagCache } from '../utils/quota-cache.js';

export const knowledgeRouter = Router();

// Rate limiter for AI embedding ingestion endpoints (30 dumps / 15 mins per IP)
const ingestionRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'IngestionRateLimitExceeded',
    message: 'Too many knowledge ingestion requests. Please wait a few minutes.',
  },
});

const infoDumpSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(3, 'Title must be at least 3 characters')
      .max(160, 'Title cannot exceed 160 characters')
      .optional(),
    content: z
      .string()
      .trim()
      .min(10, 'Info dump content must be at least 10 characters')
      .max(100_000, 'Info dump content cannot exceed 100,000 characters'),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  })
  .strict();

// ============================================================================
// 1. POST /api/knowledge/dump — Frictionless Info Dump
// ============================================================================
knowledgeRouter.post(
  '/dump',
  requireAuth,
  ingestionRateLimiter,
  validateRequest({ body: infoDumpSchema }),
  async (req: Request, res: Response) => {
    const user = req.user!;
    const { title, content, tags } = req.body as z.infer<typeof infoDumpSchema>;

    const autoTitle =
      title ||
      `Quick Note — ${new Date().toISOString().slice(0, 10)} (${content
        .slice(0, 36)
        .replace(/\s+/g, ' ')
        .trim()}...)`;

    const result = await ingestInfoDump({
      organizationId: user.organizationId, // Strictly derived from verified JWT context
      userId: user.id,
      title: autoTitle,
      content,
      tags,
    });

    res.status(201).json({
      message: 'Info dump indexed into knowledge vault',
      document: {
        id: result.document.id,
        title: result.document.title,
        sourceType: result.document.sourceType,
        chunkCount: result.chunkCount,
        status: result.document.status,
        createdAt: result.document.createdAt,
      },
      embeddingModel: result.embeddingModel,
      usedLocalEmbeddingFallback: result.usedLocalEmbeddingFallback,
    });
  }
);

// ============================================================================
// 2. GET /api/knowledge/documents — List Tenant's Knowledge Vault Documents
// ============================================================================
knowledgeRouter.get(
  '/documents',
  requireAuth,
  async (req: Request, res: Response) => {
    const user = req.user!;

    const orgDocuments = await db
      .select({
        id: documents.id,
        title: documents.title,
        originalFilename: documents.originalFilename,
        sourceType: documents.sourceType,
        mimeType: documents.mimeType,
        fileSizeBytes: documents.fileSizeBytes,
        status: documents.status,
        chunkCount: documents.chunkCount,
        rawText: documents.rawText,
        metadata: documents.metadata,
        createdAt: documents.createdAt,
      })
      .from(documents)
      .where(eq(documents.organizationId, user.organizationId))
      .orderBy(desc(documents.createdAt))
      .limit(100);

    res.status(200).json({
      documents: orgDocuments,
    });
  }
);

// ============================================================================
// 3. GET /api/knowledge/metrics/summary — Real SQL Metric Aggregations (SUM / AVG)
// ============================================================================
knowledgeRouter.get(
  '/metrics/summary',
  requireAuth,
  async (req: Request, res: Response) => {
    const user = req.user!;

    const aggregatedMetrics = await db
      .select({
        metricKey: businessMetrics.metricKey,
        metricLabel: sql<string>`MAX(${businessMetrics.metricLabel})`,
        unit: sql<string>`MAX(${businessMetrics.unit})`,
        category: sql<string>`MAX(${businessMetrics.category})`,
        dataPoints: sql<number>`COUNT(*)::int`,
        totalSum: sql<string>`ROUND(SUM(${businessMetrics.metricValue}), 2)::text`,
        averageValue: sql<string>`ROUND(AVG(${businessMetrics.metricValue}), 2)::text`,
        minValue: sql<string>`ROUND(MIN(${businessMetrics.metricValue}), 2)::text`,
        maxValue: sql<string>`ROUND(MAX(${businessMetrics.metricValue}), 2)::text`,
        earliestPeriod: sql<string>`MIN(${businessMetrics.periodStart})::text`,
        latestPeriod: sql<string>`MAX(${businessMetrics.periodEnd})::text`,
      })
      .from(businessMetrics)
      .where(eq(businessMetrics.organizationId, user.organizationId))
      .groupBy(businessMetrics.metricKey)
      .orderBy(businessMetrics.metricKey);

    res.status(200).json({
      metricsSummary: aggregatedMetrics,
    });
  }
);

const docIdParamSchema = z.object({
  id: z.string().uuid('Document ID must be a valid UUID'),
});

// ============================================================================
// 4. DELETE /api/knowledge/documents/:id — Tenant-Scoped Document Removal
// ============================================================================
knowledgeRouter.delete(
  '/documents/:id',
  requireAuth,
  validateRequest({ params: docIdParamSchema }),
  async (req: Request, res: Response) => {
    const user = req.user!;
    const { id: docId } = req.params as z.infer<typeof docIdParamSchema>;

    const [deleted] = await db
      .delete(documents)
      .where(
        and(
          eq(documents.id, docId),
          eq(documents.organizationId, user.organizationId)
        )
      )
      .returning({ id: documents.id, title: documents.title });

    if (!deleted) {
      res.status(404).json({
        error: 'DocumentNotFound',
        message: 'Document not found in your organization archive.',
      });
      return;
    }

    invalidateOrganizationRagCache(user.organizationId);

    res.status(200).json({
      message: `Removed "${deleted.title}" from archive`,
      deletedId: deleted.id,
    });
  }
);

