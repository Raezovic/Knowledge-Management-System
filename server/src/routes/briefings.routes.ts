import { and, desc, eq } from 'drizzle-orm';
import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { db } from '../db/index.js';
import { briefings } from '../db/schema.js';
import { requireAuth } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  generateExecutiveBriefing,
  getLatestBriefing,
} from '../services/briefing.service.js';

export const briefingsRouter = Router();

const briefingGenerateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'BriefingRateLimitExceeded',
    message: 'Too many briefing generation requests. Please wait a few minutes.',
  },
});

/**
 * GET /api/briefings/latest — Fetch the most recent Executive Morning Briefing for the tenant.
 * Also returns recent briefing history metadata so the executive can review past briefings.
 */
briefingsRouter.get('/latest', requireAuth, async (req: Request, res: Response) => {
  const user = req.user!;

  const [latest, history] = await Promise.all([
    getLatestBriefing(user.organizationId),
    db
      .select({
        id: briefings.id,
        title: briefings.title,
        periodStart: briefings.periodStart,
        periodEnd: briefings.periodEnd,
        modelUsed: briefings.modelUsed,
        generationMode: briefings.generationMode,
        createdAt: briefings.createdAt,
      })
      .from(briefings)
      .where(eq(briefings.organizationId, user.organizationId))
      .orderBy(desc(briefings.createdAt))
      .limit(10),
  ]);

  res.status(200).json({
    briefing: latest,
    history,
  });
});

const briefingIdParamSchema = z.object({
  id: z.string().uuid('Briefing ID must be a valid UUID'),
});

/**
 * GET /api/briefings/:id — Fetch a specific historical Executive Briefing scoped to the tenant.
 */
briefingsRouter.get(
  '/:id',
  requireAuth,
  validateRequest({ params: briefingIdParamSchema }),
  async (req: Request, res: Response) => {
    const user = req.user!;
    const { id } = req.params as z.infer<typeof briefingIdParamSchema>;

    const [found] = await db
      .select()
      .from(briefings)
      .where(
        and(eq(briefings.id, id), eq(briefings.organizationId, user.organizationId))
      )
      .limit(1);

    if (!found) {
      res.status(404).json({
        error: 'BriefingNotFound',
        message: 'Briefing not found in your organization archive.',
      });
      return;
    }

    res.status(200).json({ briefing: found });
  }
);

const generateBodySchema = z
  .object({
    forceRegenerate: z.boolean().optional(),
  })
  .optional();

/**
 * POST /api/briefings/generate — Manually trigger a fresh Executive Morning Briefing synthesis.
 */
briefingsRouter.post(
  '/generate',
  requireAuth,
  briefingGenerateLimiter,
  validateRequest({ body: generateBodySchema }),
  async (req: Request, res: Response) => {
    const user = req.user!;
    const body = (req.body ?? {}) as { forceRegenerate?: boolean };

    const generated = await generateExecutiveBriefing({
      organizationId: user.organizationId,
      userId: user.id,
      generationMode: 'MANUAL',
      forceRegenerate: Boolean(body.forceRegenerate),
    });

    res.status(201).json({
      message: 'Executive Morning Briefing synthesized successfully',
      briefing: generated,
    });
  }
);
