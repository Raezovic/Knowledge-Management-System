import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. Enums (Role-Based Access Control, Editions, Ingestion Lifecycles)
// ============================================================================

export const orgPlanEnum = pgEnum('org_plan', ['oss', 'starter', 'pro', 'enterprise']);

export const userRoleEnum = pgEnum('user_role', ['OWNER', 'MANAGER', 'MEMBER']);

export const documentSourceTypeEnum = pgEnum('document_source_type', [
  'INFO_DUMP',
  'PDF',
  'TXT',
  'MD',
  'DOCX',
  'CSV',
  'XLSX',
]);

export const documentStatusEnum = pgEnum('document_status', [
  'PENDING',
  'PROCESSING',
  'READY',
  'FAILED',
]);

export const briefingGenerationModeEnum = pgEnum('briefing_generation_mode', [
  'MANUAL',
  'SCHEDULED',
]);

// ============================================================================
// 2. Organizations Table (Root Multi-Tenant Boundary)
// ============================================================================
/**
 * Why `organizations` is the root table:
 * Both our Open-Source (single-org quickstart) and Commercial (multi-tenant SaaS)
 * editions share the exact same relational schema. Every single child table has a
 * non-nullable `organization_id` foreign key with `ON DELETE CASCADE`, ensuring
 * zero orphaned tenant data and strict data isolation on every SQL query.
 */
export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    plan: orgPlanEnum('plan').default('oss').notNull(),
    settings: jsonb('settings')
      .$type<{
        timezone?: string;
        briefingScheduleCron?: string;
        whiteLabelBrandName?: string;
        whiteLabelPrimaryColor?: string;
      }>()
      .default({})
      .notNull(),
    monthlyTokenQuota: integer('monthly_token_quota').default(5_000_000).notNull(),
    tokensUsedThisMonth: integer('tokens_used_this_month').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex('organizations_slug_idx').on(table.slug)]
);

// ============================================================================
// 3. Users Table (Tenant-Scoped Accounts & RBAC)
// ============================================================================
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull(),
    role: userRoleEnum('role').default('MEMBER').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique_idx').on(table.email),
    index('users_org_id_idx').on(table.organizationId),
  ]
);

// ============================================================================
// 4. Documents Table (Info Dumps + Uploaded Business Files Vault)
// ============================================================================
/**
 * Stores metadata for both unstructured notes/documents (`INFO_DUMP`, `PDF`, `MD`, etc.)
 * and structured spreadsheets (`CSV`, `XLSX`).
 * Includes `contentHash` (SHA-256) so duplicate uploads within the same tenant can be detected.
 */
export const documents = pgTable(
  'documents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    uploadedById: uuid('uploaded_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    originalFilename: text('original_filename'),
    sourceType: documentSourceTypeEnum('source_type').notNull(),
    mimeType: text('mime_type').notNull(),
    fileSizeBytes: bigint('file_size_bytes', { mode: 'number' }).default(0).notNull(),
    contentHash: text('content_hash'), // SHA-256 hex digest of raw content
    rawText: text('raw_text'), // Full extracted text or raw info dump note
    status: documentStatusEnum('status').default('PENDING').notNull(),
    chunkCount: integer('chunk_count').default(0).notNull(),
    errorMessage: text('error_message'),
    metadata: jsonb('metadata')
      .$type<{
        tags?: string[];
        author?: string;
        pageCount?: number;
        rowCount?: number;
        columns?: string[];
      }>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('documents_org_created_idx').on(table.organizationId, table.createdAt),
    index('documents_org_source_type_idx').on(table.organizationId, table.sourceType),
    index('documents_org_status_idx').on(table.organizationId, table.status),
  ]
);

// ============================================================================
// 5. Document Chunks Table (Vector Embeddings + HNSW Cosine Similarity Index)
// ============================================================================
/**
 * Why `document_chunks` has its own `organizationId`:
 * Denormalizing `organization_id` directly onto `document_chunks` is a critical
 * security and performance pattern for multi-tenant RAG. It allows our pgvector
 * query to filter `WHERE document_chunks.organization_id = $1` directly during the
 * index scan without needing a defensive join just to enforce tenant isolation.
 *
 * Vector Dimensions:
 * Google's `text-embedding-004` produces 768-dimensional float vectors (`vector(768)`).
 * We index this column with an HNSW index using `vector_cosine_ops` (`<=>` operator).
 */
export const documentChunks = pgTable(
  'document_chunks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id')
      .notNull()
      .references(() => documents.id, { onDelete: 'cascade' }),
    chunkIndex: integer('chunk_index').notNull(),
    content: text('content').notNull(),
    tokenEstimate: integer('token_estimate').default(0).notNull(),
    embedding: vector('embedding', { dimensions: 768 }).notNull(),
    metadata: jsonb('metadata')
      .$type<{
        documentTitle: string;
        sourceType: string;
        pageNumber?: number;
        sectionHeading?: string;
        capturedAtIso: string;
      }>()
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('document_chunks_org_id_idx').on(table.organizationId),
    index('document_chunks_doc_id_idx').on(table.documentId),
    uniqueIndex('document_chunks_doc_chunk_unique_idx').on(
      table.documentId,
      table.chunkIndex
    ),
    // HNSW Index for fast Approximate Nearest Neighbor (ANN) cosine similarity search
    index('document_chunks_embedding_hnsw_idx').using(
      'hnsw',
      table.embedding.op('vector_cosine_ops')
    ),
  ]
);

// ============================================================================
// 6. Business Metrics Table (Structured SQL Analytics for CSV / XLSX)
// ============================================================================
/**
 * Why we use `numeric(18, 4)` instead of `real`/`double precision` or LLM math:
 * LLMs hallucinate arithmetic on large CSVs, and IEEE 754 floating-point numbers
 * suffer from precision rounding errors (e.g. 0.1 + 0.2 !== 0.3).
 * By storing structured metrics in an exact `numeric(18, 4)` column with period
 * timestamps and dimensions, PostgreSQL performs exact `SUM()`, `AVG()`, and
 * period-over-period delta aggregations before passing verified numbers to Gemini.
 */
export const businessMetrics = pgTable(
  'business_metrics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    documentId: uuid('document_id').references(() => documents.id, {
      onDelete: 'cascade',
    }),
    metricKey: text('metric_key').notNull(), // Normalized slug e.g. 'monthly_recurring_revenue'
    metricLabel: text('metric_label').notNull(), // Human label e.g. 'Monthly Recurring Revenue'
    metricValue: numeric('metric_value', { precision: 18, scale: 4 }).notNull(),
    unit: text('unit').default('USD').notNull(), // e.g., 'USD', 'PERCENT', 'COUNT'
    category: text('category').default('general').notNull(), // e.g., 'revenue', 'marketing', 'ops'
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    dimensions: jsonb('dimensions')
      .$type<Record<string, string | number | boolean>>()
      .default({})
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('business_metrics_org_key_period_idx').on(
      table.organizationId,
      table.metricKey,
      table.periodStart
    ),
    index('business_metrics_org_category_idx').on(table.organizationId, table.category),
    check(
      'business_metrics_period_order_chk',
      sql`${table.periodEnd} >= ${table.periodStart}`
    ),
  ]
);

// ============================================================================
// 7. Executive Briefings Table (Synthesized Daily Wins, Risks & Action Items)
// ============================================================================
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

export const briefings = pgTable(
  'briefings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    generatedById: uuid('generated_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    title: text('title').notNull(),
    periodStart: timestamp('period_start', { withTimezone: true }).notNull(),
    periodEnd: timestamp('period_end', { withTimezone: true }).notNull(),
    executiveSummary: text('executive_summary').notNull(),
    keyWins: jsonb('key_wins').$type<BriefingWinItem[]>().default([]).notNull(),
    risksAndAnomalies: jsonb('risks_and_anomalies')
      .$type<BriefingRiskItem[]>()
      .default([])
      .notNull(),
    actionItems: jsonb('action_items').$type<BriefingActionItem[]>().default([]).notNull(),
    citations: jsonb('citations').$type<BriefingCitation[]>().default([]).notNull(),
    modelUsed: text('model_used').notNull(),
    generationMode: briefingGenerationModeEnum('generation_mode')
      .default('MANUAL')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('briefings_org_created_idx').on(table.organizationId, table.createdAt),
  ]
);

// ============================================================================
// 8. Drizzle Relational Graph Definitions
// ============================================================================
export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  documents: many(documents),
  documentChunks: many(documentChunks),
  businessMetrics: many(businessMetrics),
  briefings: many(briefings),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
  uploadedDocuments: many(documents),
  generatedBriefings: many(briefings),
}));

export const documentsRelations = relations(documents, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [documents.organizationId],
    references: [organizations.id],
  }),
  uploadedBy: one(users, {
    fields: [documents.uploadedById],
    references: [users.id],
  }),
  chunks: many(documentChunks),
  metrics: many(businessMetrics),
}));

export const documentChunksRelations = relations(documentChunks, ({ one }) => ({
  organization: one(organizations, {
    fields: [documentChunks.organizationId],
    references: [organizations.id],
  }),
  document: one(documents, {
    fields: [documentChunks.documentId],
    references: [documents.id],
  }),
}));

export const businessMetricsRelations = relations(businessMetrics, ({ one }) => ({
  organization: one(organizations, {
    fields: [businessMetrics.organizationId],
    references: [organizations.id],
  }),
  document: one(documents, {
    fields: [businessMetrics.documentId],
    references: [documents.id],
  }),
}));

export const briefingsRelations = relations(briefings, ({ one }) => ({
  organization: one(organizations, {
    fields: [briefings.organizationId],
    references: [organizations.id],
  }),
  generatedBy: one(users, {
    fields: [briefings.generatedById],
    references: [users.id],
  }),
}));
