# Vespera Dispatch — AI Business Knowledge Management & Executive Briefing System

An editorial-grade **AI Chief of Staff, Knowledge Archive & Financial Ledger** built with a traditional, security-hardened TypeScript + PostgreSQL (`pgvector`) stack.

Distills messy meeting transcripts, PDF/Word reports, and CSV/Excel financial spreadsheets into a calm **Morning Executive Dispatch** (Key Wins, Watchlist Bottlenecks, and Leadership Action Plans) plus a live streaming **Hybrid RAG Business Advisor** with clickable source footnotes.

---

## 📸 Visual Product Tour

| 1. Editorial Executive Sign-In & Architecture Showcase | 2. Morning Executive Dispatch (Wins, Watchlist & Action Plan) |
| :---: | :---: |
| ![Executive Sign-In](./docs/screenshots/01-executive-login.jpg) | ![Morning Executive Dispatch](./docs/screenshots/02-morning-dispatch.jpg) |
| **3. Company Archive & Bespoke Financial Ledger Folios** | **4. Consult Your Chief of Staff (Dynamic Hybrid RAG Q&A)** |
| ![Archive & Financial Ledger](./docs/screenshots/03-financial-ledger.jpg) | ![Consult Your Chief of Staff](./docs/screenshots/04-consult-advisor.jpg) |

---

## ✨ Core Capabilities

1. **Morning Executive Dispatch (`GET /api/briefings/latest` & `POST /api/briefings/generate`):**
   - Synthesizes recent team memos, uploaded documents, and verified PostgreSQL KPI deltas into **Wins & Momentum**, **Watchlist & Bottlenecks**, and a **Leadership Action Plan**.
   - Includes a 1-click **Share / Copy Dispatch** button for Slack, WhatsApp, or Board emails, plus an opt-in `node-cron` 7:00 AM daily scheduler.
2. **Global `⌘K` / `Ctrl+K` Executive Memo & Command Palette (`POST /api/knowledge/dump`):**
   - Press `Ctrl+K` or `⌘K` anywhere to paste raw meeting notes or voice transcripts. Automatically chunks with a 200-character sliding overlap, generates 768-dimensional embeddings, and indexes into `pgvector`.
3. **Company Archive & Financial Ledger (`POST /api/files/upload`):**
   - **Unstructured Documents (`PDF`, `DOCX`, `TXT`, `MD`):** Validated via binary magic bytes in memory, extracted, chunked, and embedded into `document_chunks`.
   - **Structured Financial Spreadsheets (`CSV`, `XLSX`):** Normalized into an exact fixed-point `numeric(18, 4)` PostgreSQL `business_metrics` table so the backend runs real SQL `SUM()`, `AVG()`, `MIN()`, `MAX()`, and period-over-period delta calculations—never relying on LLM arithmetic.
4. **Consult Your Chief of Staff — Hybrid RAG Q&A (`POST /api/chat/query`):**
   - Executes parallel `pgvector` HNSW cosine similarity searches and PostgreSQL metric aggregations, streams responses via **Server-Sent Events (SSE)**, and attaches clickable footnotes that open the **Source Footnote Drawer** with verbatim archive passages.

---

## 🛡️ Security & API Quota Architecture ("Super Safe")

- **Strict Multi-Tenant Isolation:** Every table (`users`, `documents`, `document_chunks`, `business_metrics`, `briefings`) enforces `organization_id UUID NOT NULL`. Every SQL and `pgvector` query scopes strictly by `req.user.organizationId` derived from verified JWT tokens.
- **SQL Injection Prevention:** 100% parameterized queries via **Drizzle ORM** + `pg.Pool` with a 15-second `statement_timeout`.
- **Hardened In-Memory File Uploads:** Binary magic-byte inspection (`%PDF-`, `PK\x03\x04` OOXML verification, UTF-8 null-byte rejection), filename path-traversal sanitization, and a strict 10 MiB RAM buffer ceiling.
- **Authentication & Anti-Enumeration:** `Argon2id` (64 MiB memory-hard hashing), constant-time dummy hash verification on login, and `HS256`-pinned JWTs in `HttpOnly; SameSite=Strict` cookies.
- **Indirect Prompt Injection Defense (OWASP LLM01):** All retrieved chunks and metrics are sanitized against XML tag breakout and isolated inside `<retrieved_business_data>...</retrieved_business_data>` passive data delimiters.
- **Built-In API Billing & Free-Tier Quota Savers:**
  - **SHA-256 Content Deduplication:** Re-uploading an identical file or note returns the existing record at **0 API tokens**.
  - **Smart Briefing Reuse:** Clicking *Publish Fresh Dispatch* when no new notes or files have been added today returns the existing dispatch at **0 API tokens**.
  - **In-Memory Embedding & RAG Answer Cache:** Caches normalized query embeddings and answers per tenant, invalidating automatically whenever the company archive changes.
  - **Zero-Token Local Fallback Engine:** Works end-to-end offline out of the box before you even add a `GEMINI_API_KEY`.

---

## 🏗️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Database** | PostgreSQL 16 + `pgvector` (`pgvector/pgvector:pg16`) with `HNSW` cosine index |
| **Backend (`/server`)** | Node.js, Express, TypeScript (`tsx`), `pg.Pool`, **Drizzle ORM**, `argon2`, `helmet`, `zod` |
| **AI Engine** | Official `@google/genai` SDK (`text-embedding-004`, `gemini-2.5-flash`, `gemini-2.5-pro`) |
| **Frontend (`/client`)** | React 18, Vite, TypeScript, Tailwind CSS, TanStack Query, Recharts, `cmdk`, Framer Motion, Phosphor Duotone Icons |

---

## 🚀 Quickstart (Docker + Local Dev)

### 1. Clone & Configure Environment
```powershell
git clone https://github.com/Raezovic/Knowledge-Management-System.git
cd "Knowledge-Management-System"
Copy-Item .env.example .env
```
*(Optional: Add your `GEMINI_API_KEY` in `.env`, or leave the default placeholder to run in Zero-Token Local Synthesis Mode!)*

### 2. Start PostgreSQL 16 + `pgvector` via Docker
```powershell
docker compose up -d
```

### 3. Install Dependencies & Apply SQL Migrations
```powershell
npm install
npm run db:migrate
npm run db:verify
```

### 4. Run the Automated Security Audit
```powershell
npm run security:audit
```

### 5. Launch Backend & Frontend
In **Terminal 1 (Backend API on `http://localhost:4000`)**:
```powershell
npm run dev:server
```

In **Terminal 2 (Executive Frontend on `http://localhost:5173`)**:
```powershell
npm run dev:client
```

Open **http://localhost:5173** in your browser to enter the **Vespera Dispatch** Executive Studio!

### 6. Visually Inspect Database Tables & Relationships (Drizzle Studio)
To browse all 6 PostgreSQL tables (`organizations`, `users`, `documents`, `document_chunks`, `business_metrics`, `briefings`), inspect `vector(768)` embeddings, and view foreign-key relationships in a web GUI:
```powershell
npm run db:studio
```
Then open **https://local.drizzle.studio** in your browser.

---

## 🌐 Production Cloud Deployment (Railway / Render / Fly.io / Client VPS)

In production, the compiled React frontend (`client/dist`) is served directly by the hardened Express server on a single port (`PORT=4000`), eliminating cross-domain cookie and CORS complexity:

```powershell
# Build both Frontend SPA and Backend TypeScript, then start the unified production server:
npm run build
npm run start
```
Or build and run the unified multi-stage production container via our [Dockerfile](file:///c:/Users/ADMIN/VScodeProjects/Knowledege%20Mangement%20System/Dockerfile):
```powershell
docker build -t vespera-kms:latest .
```

---

## 🏢 Dual-Edition Modes (`EDITION=oss | commercial`)

- **`EDITION=oss` (Default — Single-Company Self-Hosted / Private Client Deployment):**
  The first registered user provisions the company workspace as `OWNER`; subsequent users join that workspace as `MEMBER`. Ideal for open-source self-hosting or white-glove custom client installations.
- **`EDITION=commercial` (Multi-Tenant SaaS Mode):**
  Each self-service registration provisions a dedicated, isolated `organization` tenant inside an ACID database transaction with role-based access control (`OWNER`, `MANAGER`, `MEMBER`).
