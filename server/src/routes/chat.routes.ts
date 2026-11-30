import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validateRequest } from '../middleware/validate.js';
import {
  buildHybridRetrievalContext,
  streamHybridRagAnswer,
} from '../services/rag.service.js';

export const chatRouter = Router();

// Strict rate limit on AI query endpoint to protect against API bill abuse (25 queries / 15 mins)
const aiQueryRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'AiQueryRateLimitExceeded',
    message: 'Too many AI queries. Please wait a moment before asking another question.',
  },
});

const chatQuerySchema = z
  .object({
    question: z
      .string()
      .trim()
      .min(3, 'Question must be at least 3 characters')
      .max(2000, 'Question cannot exceed 2,000 characters'),
    topK: z.coerce.number().int().min(1).max(12).default(6),
    deepAnalysis: z.boolean().default(false),
    stream: z.boolean().default(true),
  })
  .strict();

/**
 * POST /api/chat/query — Ask Your Business (Hybrid RAG Q&A with SSE Streaming + Citations)
 *
 * Supports two transport modes controlled by `stream` (defaults to `true`):
 * 1. `stream: true` (or `Accept: text/event-stream`): Streams Server-Sent Events (`event: citations`,
 *    `event: token`, `event: done`) so the executive dashboard renders tokens and clickable source
 *    citations in real time.
 * 2. `stream: false`: Returns a complete JSON payload for simple CLI / REST callers.
 */
chatRouter.post(
  '/query',
  requireAuth,
  aiQueryRateLimiter,
  validateRequest({ body: chatQuerySchema }),
  async (req: Request, res: Response) => {
    const user = req.user!;
    const { question, topK, deepAnalysis, stream } = req.body as z.infer<
      typeof chatQuerySchema
    >;

    // 1. Run Hybrid Retrieval strictly scoped to req.user.organizationId
    const context = await buildHybridRetrievalContext(
      user.organizationId,
      question,
      topK
    );

    // Non-streaming JSON mode (convenient for quick REST / PowerShell verification)
    if (!stream) {
      let fullAnswer = '';
      const generator = streamHybridRagAnswer({
        organizationId: user.organizationId,
        question,
        deepAnalysis,
        context,
      });

      let resultMeta = { modelUsed: 'unknown', usedFallback: false };
      while (true) {
        const next = await generator.next();
        if (next.done) {
          resultMeta = next.value;
          break;
        }
        fullAnswer += next.value;
      }

      res.status(200).json({
        question,
        answer: fullAnswer,
        citations: context.chunks,
        sqlMetrics: context.metrics,
        modelUsed: resultMeta.modelUsed,
        usedLocalFallback: resultMeta.usedFallback,
      });
      return;
    }

    // 2. Server-Sent Events (SSE) Streaming Mode
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendSseEvent = (eventName: string, payload: unknown) => {
      res.write(`event: ${eventName}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      // Immediately emit verified citations & SQL metric snapshots so the UI can bind the Citation Drawer
      sendSseEvent('context', {
        citations: context.chunks,
        sqlMetrics: context.metrics,
      });

      const generator = streamHybridRagAnswer({
        organizationId: user.organizationId,
        question,
        deepAnalysis,
        context,
      });

      let fullAnswer = '';
      let resultMeta = { modelUsed: 'unknown', usedFallback: false };

      while (true) {
        const next = await generator.next();
        if (next.done) {
          resultMeta = next.value;
          break;
        }
        fullAnswer += next.value;
        sendSseEvent('token', { text: next.value });
      }

      sendSseEvent('done', {
        answer: fullAnswer,
        modelUsed: resultMeta.modelUsed,
        usedLocalFallback: resultMeta.usedFallback,
      });
      res.end();
    } catch (error) {
      sendSseEvent('error', {
        message:
          error instanceof Error
            ? error.message
            : 'Failed to stream RAG answer.',
      });
      res.end();
    }
  }
);
