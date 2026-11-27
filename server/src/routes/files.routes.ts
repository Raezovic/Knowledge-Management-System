import { Router, type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { ingestUploadedFile } from '../services/ingestion.service.js';

export const filesRouter = Router();

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // Strict 10 MiB ceiling

/**
 * Why `multer.memoryStorage()` instead of writing directly to disk?
 * Storing uploads in an in-memory Buffer (capped strictly at 10MB) allows us to:
 * 1. Inspect the raw binary magic bytes BEFORE ever touching the filesystem.
 * 2. Parse text/metrics directly in memory and commit to PostgreSQL without leaving
 *    executable files on the server disk that an attacker could try to invoke.
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
});

const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'FileUploadRateLimitExceeded',
    message: 'Too many file uploads. Please wait before uploading more files.',
  },
});

const uploadMetaSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  tags: z
    .string()
    .optional()
    .transform((val) =>
      val
        ? val
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 10)
        : []
    ),
});

// ============================================================================
// POST /api/files/upload — Hardened Multipart File Upload
// ============================================================================
filesRouter.post(
  '/upload',
  requireAuth,
  uploadRateLimiter,
  (req: Request, res: Response, next: NextFunction) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          res.status(413).json({
            error: 'PayloadTooLarge',
            message: 'Uploaded file exceeds the 10MB maximum size limit.',
          });
          return;
        }
        res.status(400).json({
          error: 'UploadError',
          message: err.message,
        });
        return;
      }
      if (err) {
        next(err);
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    const user = req.user!;

    if (!req.file) {
      res.status(400).json({
        error: 'MissingFile',
        message: "Please attach a file under the multipart field name 'file'.",
      });
      return;
    }

    const parsedMeta = uploadMetaSchema.safeParse(req.body ?? {});
    if (!parsedMeta.success) {
      res.status(400).json({
        error: 'ValidationError',
        message: 'Invalid upload metadata fields.',
      });
      return;
    }

    try {
      const result = await ingestUploadedFile({
        organizationId: user.organizationId, // Strictly derived from verified JWT context
        userId: user.id,
        originalFilename: req.file.originalname,
        buffer: req.file.buffer,
        title: parsedMeta.data.title,
        tags: parsedMeta.data.tags,
      });

      res.status(201).json({
        message: `File '${result.document.originalFilename}' ingested successfully`,
        document: {
          id: result.document.id,
          title: result.document.title,
          originalFilename: result.document.originalFilename,
          sourceType: result.detectedType,
          fileSizeBytes: result.document.fileSizeBytes,
          chunkCount: result.chunkCount,
          metricsInsertedCount: result.metricsInsertedCount,
          status: result.document.status,
          createdAt: result.document.createdAt,
        },
        embeddingModel: result.embeddingModel,
        usedLocalEmbeddingFallback: result.usedLocalEmbeddingFallback,
      });
    } catch (error) {
      res.status(422).json({
        error: 'FileValidationOrParseError',
        message:
          error instanceof Error
            ? error.message
            : 'Failed to validate or parse the uploaded file.',
      });
    }
  }
);
