export interface TextChunk {
  chunkIndex: number;
  content: string;
  tokenEstimate: number;
}

export interface ChunkerOptions {
  maxCharsPerChunk?: number;
  overlapChars?: number;
}

/**
 * Estimates token count (~4 characters per token for English business prose).
 */
export function estimateTokenCount(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

/**
 * Recursive Semantic Text Chunker with Sliding Overlap.
 *
 * Why Overlap Matters in RAG:
 * If a sentence like "Q3 enterprise churn increased to 4.8% due to onboarding delays"
 * gets split right down the middle between Chunk 1 and Chunk 2, neither chunk holds
 * the complete thought. By keeping a 200-character (~50-token) overlap window across
 * chunk boundaries and splitting along paragraph (`\n\n`) and sentence (`. `) breaks first,
 * we preserve full semantic context for `text-embedding-004`.
 */
export function chunkTextWithOverlap(
  rawText: string,
  options: ChunkerOptions = {}
): TextChunk[] {
  const maxChars = options.maxCharsPerChunk ?? 1200; // ~300 tokens per chunk
  const overlapChars = options.overlapChars ?? 200; // ~50 tokens overlap

  const normalized = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!normalized) {
    return [];
  }

  if (normalized.length <= maxChars) {
    return [
      {
        chunkIndex: 0,
        content: normalized,
        tokenEstimate: estimateTokenCount(normalized),
      },
    ];
  }

  // Split by paragraph first, then fall back to sentences if a single paragraph exceeds maxChars
  const segments: string[] = [];
  const paragraphs = normalized.split('\n\n');

  for (const para of paragraphs) {
    const trimmedPara = para.trim();
    if (!trimmedPara) continue;

    if (trimmedPara.length <= maxChars) {
      segments.push(trimmedPara);
    } else {
      // Split long paragraph along sentence boundaries
      const sentences = trimmedPara.split(/(?<=[.!?])\s+/);
      for (const sentence of sentences) {
        if (sentence.length <= maxChars) {
          segments.push(sentence);
        } else {
          // Hard slice fallback for unbroken long strings (e.g. tables or logs)
          for (let i = 0; i < sentence.length; i += maxChars - overlapChars) {
            segments.push(sentence.slice(i, i + maxChars));
          }
        }
      }
    }
  }

  const chunks: TextChunk[] = [];
  let currentBuffer = '';

  for (const segment of segments) {
    const candidate = currentBuffer ? `${currentBuffer}\n\n${segment}` : segment;

    if (candidate.length <= maxChars) {
      currentBuffer = candidate;
    } else {
      if (currentBuffer) {
        chunks.push({
          chunkIndex: chunks.length,
          content: currentBuffer.trim(),
          tokenEstimate: estimateTokenCount(currentBuffer),
        });

        // Seed the next chunk with the trailing overlap window of the previous chunk
        const tailOverlap = currentBuffer.slice(-overlapChars).trim();
        currentBuffer = tailOverlap ? `${tailOverlap}\n\n${segment}` : segment;
      } else {
        currentBuffer = segment;
      }
    }
  }

  if (currentBuffer.trim().length > 0) {
    chunks.push({
      chunkIndex: chunks.length,
      content: currentBuffer.trim(),
      tokenEstimate: estimateTokenCount(currentBuffer),
    });
  }

  return chunks;
}
