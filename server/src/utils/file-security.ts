import crypto from 'node:crypto';
import path from 'node:path';

export type SupportedUploadType = 'PDF' | 'DOCX' | 'XLSX' | 'CSV' | 'TXT' | 'MD';

export interface ValidatedFileInfo {
  sanitizedFilename: string;
  detectedType: SupportedUploadType;
  mimeType: string;
  sha256Hash: string;
  isStructuredMetricFile: boolean;
}

/**
 * Strips directory components (`../`, `..\`), null bytes, control chars,
 * and dangerous characters to prevent Path Traversal and header injection attacks
 * (OWASP ASVS V12.1).
 */
export function sanitizeFilename(rawName: string): string {
  const baseName = path.basename(rawName.replace(/\\/g, '/'));
  const cleaned = baseName
    .replace(/\0/g, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .replace(/\.{2,}/g, '.')
    .trim();

  return cleaned.slice(0, 140) || 'uploaded_file';
}

/**
 * Checks whether a buffer contains valid UTF-8 printable text without binary null bytes.
 * Used for validating `.txt`, `.md`, and `.csv` buffers.
 */
function isLikelyPrintableUtf8Text(buffer: Buffer): boolean {
  const sampleLength = Math.min(buffer.length, 8192);
  if (sampleLength === 0) return false;

  for (let i = 0; i < sampleLength; i++) {
    const byte = buffer[i]!;
    // Reject binary null bytes (0x00) or non-whitespace control bytes
    if (byte === 0x00) {
      return false;
    }
    if (byte < 0x09 || (byte > 0x0d && byte < 0x20)) {
      return false;
    }
  }
  return true;
}

/**
 * Inspects the actual binary magic bytes (file signature) of an uploaded file buffer
 * rather than blindly trusting the browser's `Content-Type` header or filename extension.
 *
 * Magic Signatures Enforced:
 * - PDF: starts with `%PDF-` (`25 50 44 46 2D`)
 * - DOCX / XLSX (OOXML ZIP container): starts with `PK\x03\x04` (`50 4B 03 04`)
 *   and contains `[Content_Types].xml` plus either `word/` (DOCX) or `xl/` (XLSX).
 * - CSV / TXT / MD: verified printable UTF-8 text (0 binary null bytes).
 */
export function validateFileMagicBytes(
  buffer: Buffer,
  originalFilename: string
): ValidatedFileInfo {
  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty (0 bytes).');
  }

  const sanitizedFilename = sanitizeFilename(originalFilename);
  const ext = path.extname(sanitizedFilename).toLowerCase();
  const sha256Hash = crypto.createHash('sha256').update(buffer).digest('hex');

  // 1. Check for PDF Magic Signature: %PDF- (0x25 0x50 0x44 0x46 0x2D)
  const isPdfMagic =
    buffer.length >= 5 &&
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d;

  if (isPdfMagic) {
    if (ext !== '.pdf') {
      throw new Error('File magic bytes indicate PDF, but extension does not match .pdf');
    }
    return {
      sanitizedFilename,
      detectedType: 'PDF',
      mimeType: 'application/pdf',
      sha256Hash,
      isStructuredMetricFile: false,
    };
  }

  // 2. Check for ZIP / OOXML Magic Signature (DOCX / XLSX): PK\x03\x04 (0x50 0x4B 0x03 0x04)
  const isZipMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;

  if (isZipMagic) {
    const rawAsciiPreview = buffer.toString('latin1');
    const hasContentTypes = rawAsciiPreview.includes('[Content_Types].xml');

    if (ext === '.docx' && hasContentTypes && rawAsciiPreview.includes('word/')) {
      return {
        sanitizedFilename,
        detectedType: 'DOCX',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        sha256Hash,
        isStructuredMetricFile: false,
      };
    }

    if (ext === '.xlsx' && hasContentTypes && rawAsciiPreview.includes('xl/')) {
      return {
        sanitizedFilename,
        detectedType: 'XLSX',
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        sha256Hash,
        isStructuredMetricFile: true,
      };
    }

    throw new Error(
      'ZIP archive detected, but it is not a valid .docx or .xlsx Office Open XML document.'
    );
  }

  // 3. Check for Plain Text formats (.csv, .txt, .md)
  if (['.csv', '.txt', '.md'].includes(ext)) {
    if (!isLikelyPrintableUtf8Text(buffer)) {
      throw new Error(
        `File '${sanitizedFilename}' contains binary or non-printable bytes and failed UTF-8 text validation.`
      );
    }

    if (ext === '.csv') {
      return {
        sanitizedFilename,
        detectedType: 'CSV',
        mimeType: 'text/csv',
        sha256Hash,
        isStructuredMetricFile: true,
      };
    }

    if (ext === '.md') {
      return {
        sanitizedFilename,
        detectedType: 'MD',
        mimeType: 'text/markdown',
        sha256Hash,
        isStructuredMetricFile: false,
      };
    }

    return {
      sanitizedFilename,
      detectedType: 'TXT',
      mimeType: 'text/plain',
      sha256Hash,
      isStructuredMetricFile: false,
    };
  }

  throw new Error(
    `Unsupported or mismatched file type for '${sanitizedFilename}'. Allowed formats: PDF, DOCX, TXT, MD, CSV, XLSX.`
  );
}
