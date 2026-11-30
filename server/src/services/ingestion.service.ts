import crypto from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import mammoth from 'mammoth';
import pdfParse from 'pdf-parse';
import { db } from '../db/index.js';
import { businessMetrics, documentChunks, documents } from '../db/schema.js';
import { chunkTextWithOverlap } from '../utils/chunker.js';
import { validateFileMagicBytes } from '../utils/file-security.js';
import { parseStructuredMetricsBuffer } from '../utils/metric-parser.js';
import { invalidateOrganizationRagCache } from '../utils/quota-cache.js';
import { generateChunkEmbeddings } from './gemini.service.js';

export interface IngestInfoDumpInput {
  organizationId: string;
  userId: string;
  title: string;
  content: string;
  tags?: string[];
}

export interface IngestFileInput {
  organizationId: string;
  userId: string;
  originalFilename: string;
  buffer: Buffer;
  title?: string;
  tags?: string[];
}

/**
 * Extracts raw UTF-8 text from unstructured document buffers (PDF, DOCX, TXT, MD).
 */
async function extractTextFromUnstructuredBuffer(
  buffer: Buffer,
  detectedType: 'PDF' | 'DOCX' | 'TXT' | 'MD'
): Promise<{ text: string; pageCount?: number }> {
  if (detectedType === 'TXT' || detectedType === 'MD') {
    return { text: buffer.toString('utf8') };
  }

  if (detectedType === 'PDF') {
    const parsedPdf = await pdfParse(buffer);
    return {
      text: parsedPdf.text.trim(),
      pageCount: parsedPdf.numpages,
    };
  }

  if (detectedType === 'DOCX') {
    const result = await mammoth.extractRawText({ buffer });
    return {
      text: result.value.trim(),
    };
  }

  throw new Error(`Unsupported unstructured document type: ${detectedType}`);
}

/**
 * Pipeline 1: Frictionless "Info Dump" Ingestion (`POST /api/knowledge/dump`)
 * 1. Chunks the raw note with a 200-char sliding overlap window.
 * 2. Generates 768-d embeddings via Gemini `text-embedding-004`.
 * 3. Stores the parent `documents` record and all `document_chunks` inside an ACID transaction
 *    strictly scoped to `organizationId`.
 */
export async function ingestInfoDump(input: IngestInfoDumpInput) {
  const contentHash = crypto
    .createHash('sha256')
    .update(input.content.trim())
    .digest('hex');

  // Quota Optimization: Check if this exact note was already indexed by this organization (0 API calls)
  const [existingDoc] = await db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.organizationId, input.organizationId),
        eq(documents.contentHash, contentHash)
      )
    )
    .limit(1);

  if (existingDoc) {
    return {
      document: existingDoc,
      chunkCount: existingDoc.chunkCount,
      embeddingModel: 'deduplicated-sha256-cache',
      usedLocalEmbeddingFallback: false,
      deduplicated: true,
    };
  }

  const chunks = chunkTextWithOverlap(input.content);
  if (chunks.length === 0) {
    throw new Error('Info dump content cannot be empty after normalization.');
  }

  const { embeddings, modelUsed, usedFallback } = await generateChunkEmbeddings(
    chunks.map((c) => c.content)
  );

  const capturedAtIso = new Date().toISOString();

  const createdDoc = await db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({
        organizationId: input.organizationId,
        uploadedById: input.userId,
        title: input.title,
        sourceType: 'INFO_DUMP',
        mimeType: 'text/plain',
        fileSizeBytes: Buffer.byteLength(input.content, 'utf8'),
        contentHash,
        rawText: input.content,
        status: 'READY',
        chunkCount: chunks.length,
        metadata: {
          tags: input.tags ?? [],
        },
      })
      .returning();

    await tx.insert(documentChunks).values(
      chunks.map((chunk, idx) => ({
        organizationId: input.organizationId,
        documentId: doc!.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        tokenEstimate: chunk.tokenEstimate,
        embedding: embeddings[idx]!,
        metadata: {
          documentTitle: input.title,
          sourceType: 'INFO_DUMP',
          capturedAtIso,
        },
      }))
    );

    return doc!;
  });

  invalidateOrganizationRagCache(input.organizationId);

  return {
    document: createdDoc,
    chunkCount: chunks.length,
    embeddingModel: modelUsed,
    usedLocalEmbeddingFallback: usedFallback,
  };
}

/**
 * Pipeline 2: Hardened Business File & Analytics Vault Ingestion (`POST /api/files/upload`)
 * - Validates binary magic bytes (`%PDF-`, `PK\x03\x04` OOXML, or verified UTF-8 text).
 * - Sanitizes filename against path traversal.
 * - For Unstructured files (`PDF`, `DOCX`, `TXT`, `MD`): extracts text, chunks with overlap,
 *   embeds with Gemini `text-embedding-004`, and saves into `document_chunks`.
 * - For Structured spreadsheets (`CSV`, `XLSX`): parses numeric KPIs into `business_metrics`
 *   for exact SQL `SUM`/`AVG` aggregations AND indexes a dataset summary chunk into `document_chunks`.
 */
export async function ingestUploadedFile(input: IngestFileInput) {
  const validated = validateFileMagicBytes(input.buffer, input.originalFilename);
  const documentTitle = input.title?.trim() || validated.sanitizedFilename;
  const capturedAtIso = new Date().toISOString();

  // Quota Optimization: SHA-256 content deduplication within the same organization (0 API calls)
  const [existingFileDoc] = await db
    .select()
    .from(documents)
    .where(
      and(
        eq(documents.organizationId, input.organizationId),
        eq(documents.contentHash, validated.sha256Hash)
      )
    )
    .limit(1);

  if (existingFileDoc) {
    return {
      document: existingFileDoc,
      detectedType: validated.detectedType,
      chunkCount: existingFileDoc.chunkCount,
      metricsInsertedCount: 0,
      rowCount: existingFileDoc.metadata?.rowCount ?? 0,
      columns: existingFileDoc.metadata?.columns ?? [],
      embeddingModel: 'deduplicated-sha256-cache',
      usedLocalEmbeddingFallback: false,
      deduplicated: true,
    };
  }

  // Branch A: Structured Analytics File (CSV / XLSX) -> business_metrics + summary chunk
  if (validated.isStructuredMetricFile) {
    const structuredType = validated.detectedType as 'CSV' | 'XLSX';
    const parsed = parseStructuredMetricsBuffer(
      input.buffer,
      structuredType,
      documentTitle
    );

    const summaryChunks = chunkTextWithOverlap(parsed.summaryTextForRag);
    const { embeddings, modelUsed, usedFallback } = await generateChunkEmbeddings(
      summaryChunks.map((c) => c.content)
    );

    const createdDoc = await db.transaction(async (tx) => {
      const [doc] = await tx
        .insert(documents)
        .values({
          organizationId: input.organizationId,
          uploadedById: input.userId,
          title: documentTitle,
          originalFilename: validated.sanitizedFilename,
          sourceType: structuredType,
          mimeType: validated.mimeType,
          fileSizeBytes: input.buffer.length,
          contentHash: validated.sha256Hash,
          rawText: parsed.summaryTextForRag,
          status: 'READY',
          chunkCount: summaryChunks.length,
          metadata: {
            tags: input.tags ?? [],
            rowCount: parsed.rowCount,
            columns: parsed.columns,
          },
        })
        .returning();

      if (parsed.metrics.length > 0) {
        await tx.insert(businessMetrics).values(
          parsed.metrics.map((metric) => ({
            organizationId: input.organizationId,
            documentId: doc!.id,
            metricKey: metric.metricKey,
            metricLabel: metric.metricLabel,
            metricValue: metric.metricValue,
            unit: metric.unit,
            category: metric.category,
            periodStart: metric.periodStart,
            periodEnd: metric.periodEnd,
            dimensions: metric.dimensions,
          }))
        );
      }

      if (summaryChunks.length > 0) {
        await tx.insert(documentChunks).values(
          summaryChunks.map((chunk, idx) => ({
            organizationId: input.organizationId,
            documentId: doc!.id,
            chunkIndex: chunk.chunkIndex,
            content: chunk.content,
            tokenEstimate: chunk.tokenEstimate,
            embedding: embeddings[idx]!,
            metadata: {
              documentTitle,
              sourceType: structuredType,
              capturedAtIso,
            },
          }))
        );
      }

      return doc!;
    });

    invalidateOrganizationRagCache(input.organizationId);

    return {
      document: createdDoc,
      detectedType: validated.detectedType,
      chunkCount: summaryChunks.length,
      metricsInsertedCount: parsed.metrics.length,
      rowCount: parsed.rowCount,
      columns: parsed.columns,
      embeddingModel: modelUsed,
      usedLocalEmbeddingFallback: usedFallback,
    };
  }

  // Branch B: Unstructured Document (PDF / DOCX / TXT / MD) -> text extraction + chunking + pgvector
  const unstructuredType = validated.detectedType as 'PDF' | 'DOCX' | 'TXT' | 'MD';
  const extracted = await extractTextFromUnstructuredBuffer(
    input.buffer,
    unstructuredType
  );

  if (!extracted.text) {
    throw new Error(
      `No readable text could be extracted from '${validated.sanitizedFilename}'.`
    );
  }

  const chunks = chunkTextWithOverlap(extracted.text);
  const { embeddings, modelUsed, usedFallback } = await generateChunkEmbeddings(
    chunks.map((c) => c.content)
  );

  const createdDoc = await db.transaction(async (tx) => {
    const [doc] = await tx
      .insert(documents)
      .values({
        organizationId: input.organizationId,
        uploadedById: input.userId,
        title: documentTitle,
        originalFilename: validated.sanitizedFilename,
        sourceType: unstructuredType,
        mimeType: validated.mimeType,
        fileSizeBytes: input.buffer.length,
        contentHash: validated.sha256Hash,
        rawText: extracted.text,
        status: 'READY',
        chunkCount: chunks.length,
        metadata: {
          tags: input.tags ?? [],
          pageCount: extracted.pageCount,
        },
      })
      .returning();

    await tx.insert(documentChunks).values(
      chunks.map((chunk, idx) => ({
        organizationId: input.organizationId,
        documentId: doc!.id,
        chunkIndex: chunk.chunkIndex,
        content: chunk.content,
        tokenEstimate: chunk.tokenEstimate,
        embedding: embeddings[idx]!,
        metadata: {
          documentTitle,
          sourceType: unstructuredType,
          pageNumber: extracted.pageCount,
          capturedAtIso,
        },
      }))
    );

    return doc!;
  });

  invalidateOrganizationRagCache(input.organizationId);

  return {
    document: createdDoc,
    detectedType: validated.detectedType,
    chunkCount: chunks.length,
    metricsInsertedCount: 0,
    pageCount: extracted.pageCount ?? null,
    embeddingModel: modelUsed,
    usedLocalEmbeddingFallback: usedFallback,
  };
}
