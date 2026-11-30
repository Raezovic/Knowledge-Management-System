// ============================================================================
// Typed API Client for AI Business Knowledge Management & Executive Briefing System
// Uses `credentials: 'include'` so HttpOnly SameSite=Strict cookies travel safely.
// ============================================================================

export interface AuthUser {
  id: string;
  organizationId: string;
  email: string;
  fullName: string;
  role: 'OWNER' | 'MANAGER' | 'MEMBER';
}

export interface OrganizationInfo {
  id: string;
  name: string;
  slug: string;
  plan: 'oss' | 'starter' | 'pro' | 'enterprise';
  monthlyTokenQuota?: number;
  tokensUsedThisMonth?: number;
}

export interface BriefingCitation {
  sourceId: string;
  sourceTitle: string;
  sourceType: 'DOCUMENT' | 'INFO_DUMP' | 'METRIC';
  snippet: string;
  capturedAt: string;
}

export interface BriefingWinItem {
  title: string;
  summary: string;
  metricImpact?: string;
  citations: BriefingCitation[];
}

export interface BriefingRiskItem {
  title: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  summary: string;
  citations: BriefingCitation[];
}

export interface BriefingActionItem {
  task: string;
  ownerRole: string;
  priority: 'P1' | 'P2' | 'P3';
  rationale: string;
}

export interface ExecutiveBriefing {
  id: string;
  organizationId: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  executiveSummary: string;
  keyWins: BriefingWinItem[];
  risksAndAnomalies: BriefingRiskItem[];
  actionItems: BriefingActionItem[];
  citations: BriefingCitation[];
  modelUsed: string;
  generationMode: 'MANUAL' | 'SCHEDULED';
  createdAt: string;
}

export interface VaultDocument {
  id: string;
  title: string;
  originalFilename: string | null;
  sourceType: 'INFO_DUMP' | 'PDF' | 'TXT' | 'MD' | 'DOCX' | 'CSV' | 'XLSX';
  mimeType: string;
  fileSizeBytes: number;
  status: 'PENDING' | 'PROCESSING' | 'READY' | 'FAILED';
  chunkCount: number;
  rawText?: string | null;
  metadata: {
    tags?: string[];
    pageCount?: number;
    rowCount?: number;
    columns?: string[];
  };
  createdAt: string;
}

export interface SqlMetricSummary {
  metricKey: string;
  metricLabel: string;
  unit: string;
  category: string;
  dataPoints: number;
  totalSum: string;
  averageValue: string;
  minValue: string;
  maxValue: string;
  latestValue?: string | null;
  previousValue?: string | null;
  deltaPercent?: number | null;
  earliestPeriod: string;
  latestPeriod: string;
}

export interface RetrievedChunkCitation {
  citationId: string;
  chunkId: string;
  documentId: string;
  documentTitle: string;
  sourceType: string;
  chunkIndex: number;
  similarityScore: number;
  snippet: string;
  capturedAtIso: string;
}

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    const errJson = (await response.json().catch(() => null)) as {
      message?: string;
      details?: Array<{ field: string; message: string }>;
    } | null;

    if (errJson?.details && errJson.details.length > 0) {
      throw new Error(
        errJson.details.map((d) => `${d.field}: ${d.message}`).join(' | ')
      );
    }
    throw new Error(errJson?.message || `Request failed with status ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export const api = {
  getMe: () =>
    apiRequest<{ user: AuthUser; organization: OrganizationInfo | null }>('/api/auth/me'),

  login: (payload: { email: string; password: string }) =>
    apiRequest<{
      user: AuthUser;
      organization: OrganizationInfo;
    }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    organizationName?: string;
  }) =>
    apiRequest<{
      user: AuthUser;
      organization: OrganizationInfo;
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () =>
    apiRequest<{ message: string }>('/api/auth/logout', {
      method: 'POST',
    }),

  getLatestBriefing: () =>
    apiRequest<{
      briefing: ExecutiveBriefing | null;
      history: Array<{
        id: string;
        title: string;
        createdAt: string;
        modelUsed: string;
        generationMode: string;
      }>;
    }>('/api/briefings/latest'),

  getBriefingById: (id: string) =>
    apiRequest<{ briefing: ExecutiveBriefing }>(`/api/briefings/${id}`),

  generateBriefing: (forceRegenerate = false) =>
    apiRequest<{ message: string; briefing: ExecutiveBriefing }>(
      '/api/briefings/generate',
      {
        method: 'POST',
        body: JSON.stringify({ forceRegenerate }),
      }
    ),

  createInfoDump: (payload: { title?: string; content: string; tags?: string[] }) =>
    apiRequest<{
      message: string;
      document: VaultDocument;
      embeddingModel: string;
      usedLocalEmbeddingFallback: boolean;
    }>('/api/knowledge/dump', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDocuments: () =>
    apiRequest<{ documents: VaultDocument[] }>('/api/knowledge/documents'),

  deleteDocument: (id: string) =>
    apiRequest<{ message: string; deletedId: string }>(
      `/api/knowledge/documents/${id}`,
      {
        method: 'DELETE',
      }
    ),

  getMetricsSummary: () =>
    apiRequest<{ metricsSummary: SqlMetricSummary[] }>('/api/knowledge/metrics/summary'),

  uploadFile: (file: File, title?: string, tags?: string) => {
    const formData = new FormData();
    formData.append('file', file);
    if (title?.trim()) formData.append('title', title.trim());
    if (tags?.trim()) formData.append('tags', tags.trim());

    return apiRequest<{
      message: string;
      document: VaultDocument & { metricsInsertedCount?: number };
      embeddingModel: string;
      usedLocalEmbeddingFallback: boolean;
    }>('/api/files/upload', {
      method: 'POST',
      body: formData,
    });
  },
};

/**
 * Streams Server-Sent Events (`event: context`, `event: token`, `event: done`)
 * from `POST /api/chat/query`.
 */
export async function streamRagChatQuery(options: {
  question: string;
  deepAnalysis: boolean;
  onContext: (ctx: {
    citations: RetrievedChunkCitation[];
    sqlMetrics: SqlMetricSummary[];
  }) => void;
  onToken: (tokenText: string) => void;
  onDone: (meta: { modelUsed: string; usedLocalFallback: boolean }) => void;
  onError: (errMsg: string) => void;
}): Promise<void> {
  const response = await fetch('/api/chat/query', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
    },
    body: JSON.stringify({
      question: options.question,
      deepAnalysis: options.deepAnalysis,
      topK: 6,
      stream: true,
    }),
  });

  if (!response.ok || !response.body) {
    const errJson = (await response.json().catch(() => null)) as {
      message?: string;
    } | null;
    options.onError(errJson?.message || `Query failed (${response.status})`);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const frames = buffer.split('\n\n');
    buffer = frames.pop() ?? '';

    for (const frame of frames) {
      const lines = frame.split('\n');
      let eventType = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventType = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataStr += line.slice(5).trim();
        }
      }

      if (!dataStr) continue;

      try {
        const parsed = JSON.parse(dataStr);
        if (eventType === 'context') {
          options.onContext(parsed);
        } else if (eventType === 'token') {
          options.onToken(parsed.text ?? '');
        } else if (eventType === 'done') {
          options.onDone(parsed);
        } else if (eventType === 'error') {
          options.onError(parsed.message ?? 'Streaming error');
        }
      } catch {
        // Ignore malformed SSE frame
      }
    }
  }
}
