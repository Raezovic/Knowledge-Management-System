import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { getCachedEmbedding, setCachedEmbedding } from '../utils/quota-cache.js';

const EMBEDDING_DIMENSIONS = 768;

let genAiClient: GoogleGenAI | null = null;

/**
 * Returns a singleton `@google/genai` SDK client when a valid `GEMINI_API_KEY` is configured.
 */
export function getGeminiClient(): GoogleGenAI | null {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return null;
  }

  if (!genAiClient) {
    genAiClient = new GoogleGenAI({ apiKey });
  }
  return genAiClient;
}

/**
 * Deterministic 768-dimensional unit-vector fallback for offline local development
 * when `GEMINI_API_KEY` has not been set yet.
 *
 * Why? This lets developers test the full end-to-end PostgreSQL `vector(768)` + HNSW
 * ingestion pipeline locally before adding their API key, while producing real
 * normalized float vectors that satisfy cosine similarity math.
 */
function generateDeterministicDevEmbedding(text: string): number[] {
  const vector: number[] = new Array<number>(EMBEDDING_DIMENSIONS);
  let sumSquares = 0;

  // Tokenize words so texts sharing vocabulary point in similar directions in dev mode
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);

  vector.fill(0);

  const tokensToHash = words.length > 0 ? words : [text];
  for (const token of tokensToHash) {
    const digest = crypto.createHash('sha256').update(token).digest();
    for (let i = 0; i < 24; i++) {
      const dimIndex =
        ((digest[i % digest.length]! << 8) | digest[(i + 1) % digest.length]!) %
        EMBEDDING_DIMENSIONS;
      const sign = (digest[(i + 2) % digest.length]! & 1) === 0 ? 1 : -1;
      vector[dimIndex]! += sign * 1.0;
    }
  }

  for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
    sumSquares += vector[i]! * vector[i]!;
  }

  const magnitude = Math.sqrt(sumSquares) || 1;
  for (let i = 0; i < EMBEDDING_DIMENSIONS; i++) {
    vector[i] = Number((vector[i]! / magnitude).toFixed(6));
  }

  return vector;
}

/**
 * Generates a 768-dimensional vector embedding for a single text string using
 * Google's `text-embedding-004` model via `@google/genai`.
 */
export async function generateEmbedding(text: string): Promise<{
  embedding: number[];
  modelUsed: string;
  usedFallback: boolean;
}> {
  // 1. Check in-memory normalized text embedding cache first (0 API tokens if hit)
  const cached = getCachedEmbedding(text);
  if (cached) {
    return {
      embedding: cached,
      modelUsed: `${env.GEMINI_EMBEDDING_MODEL} (cached)`,
      usedFallback: false,
    };
  }

  const client = getGeminiClient();

  if (!client) {
    const devVec = generateDeterministicDevEmbedding(text);
    setCachedEmbedding(text, devVec);
    return {
      embedding: devVec,
      modelUsed: 'local-deterministic-768-fallback',
      usedFallback: true,
    };
  }

  const response = await client.models.embedContent({
    model: env.GEMINI_EMBEDDING_MODEL,
    contents: text,
    config: {
      outputDimensionality: EMBEDDING_DIMENSIONS,
    },
  });

  const values = response.embeddings?.[0]?.values;
  if (!values || values.length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Gemini embedding model '${env.GEMINI_EMBEDDING_MODEL}' returned ${
        values?.length ?? 0
      } dimensions (expected ${EMBEDDING_DIMENSIONS}).`
    );
  }

  setCachedEmbedding(text, values);

  return {
    embedding: values,
    modelUsed: env.GEMINI_EMBEDDING_MODEL,
    usedFallback: false,
  };
}

/**
 * Generates embeddings for an array of text chunks sequentially/in controlled batches
 * to respect Gemini API rate limits.
 */
export async function generateChunkEmbeddings(chunks: string[]): Promise<{
  embeddings: number[][];
  modelUsed: string;
  usedFallback: boolean;
}> {
  const embeddings: number[][] = [];
  let modelUsed = env.GEMINI_EMBEDDING_MODEL;
  let usedFallback = false;

  for (const chunkText of chunks) {
    const result = await generateEmbedding(chunkText);
    embeddings.push(result.embedding);
    modelUsed = result.modelUsed;
    usedFallback = result.usedFallback;
  }

  return { embeddings, modelUsed, usedFallback };
}
